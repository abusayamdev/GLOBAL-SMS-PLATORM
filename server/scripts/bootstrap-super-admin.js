import { MongoClient } from "mongodb";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Legacy promotion workflow (pre-Phase 1.5A): promotes an existing verified,
// active legacy "admin" account to super_admin. For creating a new initial
// Super Admin through Better Auth-compatible account creation in development,
// use setup-super-admin.js. This script remains dry-run by default and has not
// been executed against a database.

const REQUIRED_ENV = [
  "SUPER_ADMIN_BOOTSTRAP_MONGODB_URI",
  "SUPER_ADMIN_BOOTSTRAP_DB_NAME",
  "SUPER_ADMIN_BOOTSTRAP_ALLOWED_HOST",
  "SUPER_ADMIN_BOOTSTRAP_EXPECTED_REPLICA_SET",
  "SUPER_ADMIN_BOOTSTRAP_EMAIL",
  "SUPER_ADMIN_BOOTSTRAP_ENVIRONMENT",
  "SUPER_ADMIN_BOOTSTRAP_CONFIRMATION",
];
const CONFIRMATION = "I_CONFIRM_NONPRODUCTION_BOOTSTRAP";
const DATABASE_NAME_PATTERNS = Object.freeze({
  disposable: /^global_sms_(?:poc|test|dev)(?:_[a-z0-9_]+)?$/,
  staging: /^global_sms_staging(?:_[a-z0-9_]+)?$/,
});
const SECURITY_STATE_ID = "role-governance";

export class BootstrapConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = "BootstrapConfigurationError";
  }
}

export function parseBootstrapArgs(args) {
  const allowed = new Set(["--apply", "--dry-run"]);
  if (args.some((argument) => !allowed.has(argument))) {
    throw new BootstrapConfigurationError(
      "Only --dry-run and --apply are supported."
    );
  }
  if (args.includes("--apply") && args.includes("--dry-run")) {
    throw new BootstrapConfigurationError(
      "Choose either --dry-run or --apply, not both."
    );
  }
  if (args.filter((argument) => argument === "--apply").length > 1) {
    throw new BootstrapConfigurationError("--apply may be specified once.");
  }
  if (args.filter((argument) => argument === "--dry-run").length > 1) {
    throw new BootstrapConfigurationError("--dry-run may be specified once.");
  }
  return { apply: args.includes("--apply") };
}

function parseMongoUri(uri, name) {
  try {
    const parsed = new URL(uri);
    if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
      throw new Error();
    }
    return parsed;
  } catch {
    throw new BootstrapConfigurationError(`${name} is invalid.`);
  }
}

export function getBootstrapConfig(env = process.env, args = []) {
  const missing = REQUIRED_ENV.filter((key) => !env[key]?.trim());
  if (missing.length) {
    throw new BootstrapConfigurationError(
      `Missing required bootstrap configuration: ${missing.join(", ")}`
    );
  }

  const { apply } = parseBootstrapArgs(args);
  const environment = env.SUPER_ADMIN_BOOTSTRAP_ENVIRONMENT;
  const databaseName = env.SUPER_ADMIN_BOOTSTRAP_DB_NAME;
  const uri = env.SUPER_ADMIN_BOOTSTRAP_MONGODB_URI;
  const allowedHost =
    env.SUPER_ADMIN_BOOTSTRAP_ALLOWED_HOST.toLowerCase();
  const targetEmail = env.SUPER_ADMIN_BOOTSTRAP_EMAIL.trim().toLowerCase();

  if (!Object.hasOwn(DATABASE_NAME_PATTERNS, environment)) {
    throw new BootstrapConfigurationError(
      "Bootstrap is restricted to disposable or staging environments."
    );
  }
  if (!DATABASE_NAME_PATTERNS[environment].test(databaseName)) {
    throw new BootstrapConfigurationError(
      "Bootstrap database name does not match the declared non-production environment."
    );
  }
  if (env.SUPER_ADMIN_BOOTSTRAP_CONFIRMATION !== CONFIRMATION) {
    throw new BootstrapConfigurationError(
      "Explicit non-production bootstrap confirmation is required."
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
    throw new BootstrapConfigurationError(
      "SUPER_ADMIN_BOOTSTRAP_EMAIL must be a valid email address."
    );
  }

  const parsedUri = parseMongoUri(
    uri,
    "SUPER_ADMIN_BOOTSTRAP_MONGODB_URI"
  );
  if (parsedUri.hostname.toLowerCase() !== allowedHost) {
    throw new BootstrapConfigurationError(
      "Bootstrap URI host does not match the exact allowed host."
    );
  }
  const uriDatabase = decodeURIComponent(
    parsedUri.pathname.replace(/^\/+/, "")
  );
  if (uriDatabase && uriDatabase !== databaseName) {
    throw new BootstrapConfigurationError(
      "Bootstrap URI database does not match the explicit target database."
    );
  }

  if (env.MONGODB_URI) {
    const applicationUri = parseMongoUri(env.MONGODB_URI, "MONGODB_URI");
    if (
      applicationUri.hostname.toLowerCase() ===
      parsedUri.hostname.toLowerCase()
    ) {
      throw new BootstrapConfigurationError(
        "Bootstrap host matches the configured application MongoDB host."
      );
    }
  }
  if (
    env.ADMIN_EMAIL &&
    env.ADMIN_EMAIL.trim().toLowerCase() !== targetEmail
  ) {
    throw new BootstrapConfigurationError(
      "Bootstrap target must match the configured legacy ADMIN_EMAIL."
    );
  }

  return {
    apply,
    allowedHost,
    databaseName,
    environment,
    expectedReplicaSet:
      env.SUPER_ADMIN_BOOTSTRAP_EXPECTED_REPLICA_SET,
    targetEmail,
    uri,
  };
}

function validateTargetUser(user, targetEmail) {
  if (!user) {
    throw new Error("The explicitly configured bootstrap account was not found.");
  }
  if (
    user.email?.toLowerCase() !== targetEmail ||
    user.emailVerified !== true ||
    user.banned === true ||
    user.role !== "admin"
  ) {
    throw new Error(
      "Bootstrap requires the verified, active legacy account with exactly the admin role."
    );
  }
  return user;
}

async function findExistingSuperAdmin(users, options) {
  return users.findOne(
    { role: /(^|,)super_admin(,|$)/ },
    options
  );
}

async function readBootstrapState(database, config) {
  const users = database.collection("user");
  const existingSuperAdmin = await findExistingSuperAdmin(users);
  if (existingSuperAdmin) {
    throw new Error("A Super Admin already exists; bootstrap is one-time.");
  }

  const target = validateTargetUser(
    await users.findOne({ email: config.targetEmail }),
    config.targetEmail
  );
  return { target };
}

async function applyBootstrap(client, database, config) {
  const users = database.collection("user");
  const states = database.collection("platform_security_state");
  const auditEvents = database.collection("audit_events");
  const session = client.startSession();
  const bootstrapTime = new Date();
  let promoted = false;

  try {
    await session.withTransaction(async () => {
      let state = await states.findOne(
        { _id: SECURITY_STATE_ID },
        { session }
      );
      if (!state) {
        await states.insertOne(
          {
            _id: SECURITY_STATE_ID,
            activeSuperAdminCount: 0,
            revision: 0,
            createdAt: bootstrapTime,
            updatedAt: bootstrapTime,
          },
          { session }
        );
      }

      await states.updateOne(
        { _id: SECURITY_STATE_ID },
        {
          $inc: { revision: 1 },
          $set: { updatedAt: bootstrapTime },
        },
        { session }
      );

      const existingSuperAdmin = await findExistingSuperAdmin(users, {
        session,
      });
      if (existingSuperAdmin) {
        throw new Error("A Super Admin already exists; bootstrap is one-time.");
      }

      const target = validateTargetUser(
        await users.findOne({ email: config.targetEmail }, { session }),
        config.targetEmail
      );
      const update = await users.updateOne(
        {
          _id: target._id,
          email: config.targetEmail,
          emailVerified: true,
          banned: { $ne: true },
          role: "admin",
        },
        { $set: { role: "super_admin", updatedAt: bootstrapTime } },
        { session }
      );
      if (update.modifiedCount !== 1) {
        throw new Error("The bootstrap account changed before promotion.");
      }

      await states.updateOne(
        { _id: SECURITY_STATE_ID },
        { $set: { activeSuperAdminCount: 1, updatedAt: bootstrapTime } },
        { session }
      );
      await auditEvents.insertOne(
        {
          actorId: null,
          action: "SUPER_ADMIN_BOOTSTRAPPED",
          targetType: "user",
          targetId: target._id.toString(),
          result: "SUCCESS",
          metadata: {
            previousRole: "admin",
            newRole: "super_admin",
            environment: config.environment,
          },
          createdAt: bootstrapTime,
        },
        { session }
      );
      promoted = true;
    });
  } finally {
    await session.endSession();
  }

  if (!promoted) {
    throw new Error("Bootstrap transaction completed without a role change.");
  }
}

export async function runBootstrap({
  env = process.env,
  args = process.argv.slice(2),
  MongoClientClass = MongoClient,
  output = console,
} = {}) {
  const config = getBootstrapConfig(env, args);
  const client = new MongoClientClass(config.uri, {
    appName: "global-sms-super-admin-bootstrap",
    connectTimeoutMS: 10000,
    serverSelectionTimeoutMS: 10000,
  });

  try {
    await client.connect();
    const hello = await client.db("admin").command({ hello: 1 });
    if (
      hello.setName !== config.expectedReplicaSet ||
      hello.isWritablePrimary !== true ||
      !Number.isInteger(hello.maxWireVersion) ||
      hello.maxWireVersion < 7
    ) {
      throw new Error(
        "MongoDB did not identify as the expected writable replica set."
      );
    }

    const database = client.db(config.databaseName);
    const { target } = await readBootstrapState(database, config);
    if (!config.apply) {
      output.log(
        "DRY RUN: eligible legacy admin account found; no database changes made."
      );
      return;
    }

    await applyBootstrap(client, database, config);
    output.log(
      "SUCCESS: Super Admin role assigned and audit event recorded."
    );
    return { targetId: target._id.toString() };
  } finally {
    await client.close();
  }
}

const scriptPath = process.argv[1]
  ? resolve(process.argv[1])
  : undefined;
if (scriptPath === fileURLToPath(import.meta.url)) {
  try {
    await runBootstrap();
  } catch (error) {
    const safeMessage =
      error instanceof BootstrapConfigurationError
        ? error.message
        : error?.code === 11000
          ? "Bootstrap stopped because a unique governance record already exists."
          : `Bootstrap stopped safely (${error?.name ?? "Error"}).`;
    console.error(safeMessage);
    process.exitCode = 1;
  }
}
