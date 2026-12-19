import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { admin } from "better-auth/plugins";
import { MongoClient } from "mongodb";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createAuthOptions,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "../auth/config.js";
import { getBetterAuthAdminOptions } from "../auth/role-permissions.js";

// Phase 1.5A secure initial Super Admin setup — CLI-only, development-only.
// No HTTP endpoint and no public registration path invokes this workflow.
// Account creation uses Better Auth's documented Admin server API
// (`auth.api.createUser`) with the real Mongo adapter so password hashing,
// user/account records, and Better Auth schema stay compatible.
//
// Safety properties:
// - Dry-run by default; --apply requires explicit confirmation.
// - Dedicated SUPER_ADMIN_SETUP_* target variables; no fallback to application
//   MONGODB_URI/MONGODB_DB_NAME values.
// - Requires NODE_ENV=development and SUPER_ADMIN_SETUP_ENVIRONMENT=development.
// - Refuses production; production setup needs a separately approved procedure.
// - Never overwrites or modifies existing accounts; re-running for an existing
//   Super Admin with the same email is an idempotent no-op.
// - Password is read only from SUPER_ADMIN_SETUP_PASSWORD for --apply and is
//   never printed, returned, logged, or written to source control.
// - Does not create any account during preparation; it must be executed by an
//   authorized operator against the approved development target.

export const SUPER_ADMIN_SETUP_CONFIRMATION =
  "I_CONFIRM_DEVELOPMENT_SUPER_ADMIN_SETUP";

const REQUIRED_ENV = [
  "SUPER_ADMIN_SETUP_MONGODB_URI",
  "SUPER_ADMIN_SETUP_DB_NAME",
  "SUPER_ADMIN_SETUP_ALLOWED_HOST",
  "SUPER_ADMIN_SETUP_EXPECTED_REPLICA_SET",
  "SUPER_ADMIN_SETUP_EMAIL",
  "SUPER_ADMIN_SETUP_NAME",
  "SUPER_ADMIN_SETUP_ENVIRONMENT",
];

// Owner-confirmed dedicated development database (Phase 1.5A). A fresh
// development database may use the recommended global_sms_development/dev name.
const OWNER_APPROVED_DEVELOPMENT_DATABASE_NAMES = Object.freeze([
  "GLOBALMessage",
]);
const DEVELOPMENT_DATABASE_PATTERN =
  /^global_sms_(?:development|dev)(?:_[a-z0-9_]+)?$/;

export class SuperAdminSetupConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = "SuperAdminSetupConfigurationError";
  }
}

export function parseSuperAdminSetupArgs(args = []) {
  const allowed = new Set(["--dry-run", "--apply"]);
  if (args.some((argument) => !allowed.has(argument))) {
    throw new SuperAdminSetupConfigurationError(
      "Only --dry-run and --apply are supported."
    );
  }
  if (args.includes("--apply") && args.includes("--dry-run")) {
    throw new SuperAdminSetupConfigurationError(
      "Choose either --dry-run or --apply, not both."
    );
  }
  if (args.filter((argument) => argument === "--apply").length > 1) {
    throw new SuperAdminSetupConfigurationError(
      "--apply may be specified once."
    );
  }
  if (args.filter((argument) => argument === "--dry-run").length > 1) {
    throw new SuperAdminSetupConfigurationError(
      "--dry-run may be specified once."
    );
  }
  return { apply: args.includes("--apply") };
}

function validateSetupPassword(password) {
  if (
    typeof password !== "string" ||
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH
  ) {
    throw new SuperAdminSetupConfigurationError(
      `SUPER_ADMIN_SETUP_PASSWORD must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters when --apply is used.`
    );
  }
}

function parseMongoUri(uri, name) {
  try {
    const parsed = new URL(uri);
    if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
      throw new Error();
    }
    if (!parsed.hostname) throw new Error();
    return parsed;
  } catch {
    throw new SuperAdminSetupConfigurationError(`${name} is invalid.`);
  }
}

function isAllowedDevelopmentDatabase(name) {
  return (
    OWNER_APPROVED_DEVELOPMENT_DATABASE_NAMES.some(
      (approved) => approved.toLowerCase() === name.toLowerCase()
    ) || DEVELOPMENT_DATABASE_PATTERN.test(name)
  );
}

export function getSuperAdminSetupConfig(env = process.env, args = []) {
  const { apply } = parseSuperAdminSetupArgs(args);

  if (
    env.NODE_ENV === "production" ||
    env.SUPER_ADMIN_SETUP_ENVIRONMENT === "production"
  ) {
    throw new SuperAdminSetupConfigurationError(
      "Production Super Admin setup is refused; a separately approved production procedure is required."
    );
  }
  if (env.NODE_ENV !== "development") {
    throw new SuperAdminSetupConfigurationError(
      "Super Admin setup requires NODE_ENV=development."
    );
  }

  const missing = REQUIRED_ENV.filter((key) => !env[key]?.trim());
  if (missing.length) {
    throw new SuperAdminSetupConfigurationError(
      `Missing required Super Admin setup configuration: ${missing.join(", ")}`
    );
  }

  const environment = env.SUPER_ADMIN_SETUP_ENVIRONMENT.trim();
  if (environment !== "development") {
    throw new SuperAdminSetupConfigurationError(
      "Super Admin setup is restricted to the development environment."
    );
  }
  if (
    env.DATABASE_ENVIRONMENT &&
    env.DATABASE_ENVIRONMENT.trim() !== "development"
  ) {
    throw new SuperAdminSetupConfigurationError(
      "Super Admin setup refuses a non-development DATABASE_ENVIRONMENT."
    );
  }

  const databaseName = env.SUPER_ADMIN_SETUP_DB_NAME.trim();
  if (!isAllowedDevelopmentDatabase(databaseName)) {
    throw new SuperAdminSetupConfigurationError(
      "Super Admin setup requires the owner-approved development database or a global_sms_development/global_sms_dev database name."
    );
  }

  const targetEmail = env.SUPER_ADMIN_SETUP_EMAIL.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
    throw new SuperAdminSetupConfigurationError(
      "SUPER_ADMIN_SETUP_EMAIL must be a valid email address."
    );
  }
  const name = env.SUPER_ADMIN_SETUP_NAME.trim();
  if (name.length < 1 || name.length > 100) {
    throw new SuperAdminSetupConfigurationError(
      "SUPER_ADMIN_SETUP_NAME must be 1-100 characters."
    );
  }

  const confirmation = env.SUPER_ADMIN_SETUP_CONFIRMATION;
  if (apply && confirmation !== SUPER_ADMIN_SETUP_CONFIRMATION) {
    throw new SuperAdminSetupConfigurationError(
      `Applying Super Admin setup requires SUPER_ADMIN_SETUP_CONFIRMATION=${SUPER_ADMIN_SETUP_CONFIRMATION}.`
    );
  }
  if (apply) {
    validateSetupPassword(env.SUPER_ADMIN_SETUP_PASSWORD);
  }

  const uri = env.SUPER_ADMIN_SETUP_MONGODB_URI;
  const allowedHost = env.SUPER_ADMIN_SETUP_ALLOWED_HOST.trim().toLowerCase();
  const expectedReplicaSet =
    env.SUPER_ADMIN_SETUP_EXPECTED_REPLICA_SET.trim();
  if (!expectedReplicaSet) {
    throw new SuperAdminSetupConfigurationError(
      "Missing required Super Admin setup configuration: SUPER_ADMIN_SETUP_EXPECTED_REPLICA_SET"
    );
  }

  const parsedUri = parseMongoUri(uri, "SUPER_ADMIN_SETUP_MONGODB_URI");
  if (parsedUri.hostname.toLowerCase() !== allowedHost) {
    throw new SuperAdminSetupConfigurationError(
      "Super Admin setup URI host does not match the exact allowed host."
    );
  }
  const uriDatabase = decodeURIComponent(
    parsedUri.pathname.replace(/^\/+/, "")
  );
  if (uriDatabase && uriDatabase !== databaseName) {
    throw new SuperAdminSetupConfigurationError(
      "Super Admin setup URI database does not match the explicit target database."
    );
  }

  // Deliberately omit password and confirmation from the returned config.
  return {
    apply,
    allowedHost,
    databaseName,
    email: targetEmail,
    environment,
    expectedReplicaSet,
    name,
    uri,
  };
}

export function createSuperAdminSetupAuth({
  database,
  client,
  adapterFactory = mongodbAdapter,
  betterAuthImpl = betterAuth,
} = {}) {
  if (!database) {
    throw new Error("Super Admin setup requires a database instance.");
  }
  const databaseAdapter = client
    ? adapterFactory(database, { client })
    : adapterFactory(database);
  return betterAuthImpl(
    createAuthOptions(
      {
        authUrl: "http://localhost:3000",
        frontendOrigin: "http://localhost:3000",
        isProduction: false,
      },
      databaseAdapter,
      {
        adminPlugin: admin,
        adminPluginOptions: getBetterAuthAdminOptions(),
        // No public signup gate: this trusted CLI uses the privileged Admin
        // server API after its own environment/target/confirmation checks.
      }
    )
  );
}

export async function createSuperAdminAccountDefault({
  database,
  client,
  email,
  name,
  password,
}) {
  const setupAuth = createSuperAdminSetupAuth({ database, client });
  const result = await setupAuth.api.createUser({
    body: {
      email,
      password,
      name,
      role: "super_admin",
      data: { emailVerified: true },
    },
  });
  const createdUser = result?.user;
  if (!createdUser?.id || createdUser.role !== "super_admin") {
    throw new SuperAdminSetupConfigurationError(
      "Super Admin account creation did not return a verified super_admin user."
    );
  }
  return { userId: createdUser.id };
}

function safeError(error) {
  if (error instanceof SuperAdminSetupConfigurationError) return error.message;
  if (error?.code === 11000) {
    return "Super Admin setup stopped because an account already exists.";
  }
  return `Super Admin setup stopped safely (${error?.name ?? "Error"}).`;
}

export async function runSuperAdminSetup({
  env = process.env,
  args = process.argv.slice(2),
  MongoClientClass = MongoClient,
  createSuperAdminAccount = createSuperAdminAccountDefault,
  output = console,
} = {}) {
  const config = getSuperAdminSetupConfig(env, args);
  const password = config.apply ? env.SUPER_ADMIN_SETUP_PASSWORD : undefined;
  const client = new MongoClientClass(config.uri, {
    appName: "global-sms-super-admin-setup",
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
      throw new SuperAdminSetupConfigurationError(
        "MongoDB did not identify as the expected writable replica set."
      );
    }

    const database = client.db(config.databaseName);
    const users = database.collection("user");
    const existing = await users.findOne({ email: config.email });

    if (existing) {
      if (existing.role === "super_admin") {
        output.log(
          "NO-OP: Super Admin account already exists; no changes made."
        );
        return { created: false, alreadyExists: true };
      }
      throw new SuperAdminSetupConfigurationError(
        "An account with this email already exists with a different role; refusing to overwrite or modify it."
      );
    }

    if (!config.apply) {
      output.log(
        "DRY RUN: Super Admin account does not exist; no changes made."
      );
      return { created: false, alreadyExists: false };
    }

    validateSetupPassword(password);
    try {
      await createSuperAdminAccount({
        database,
        client,
        email: config.email,
        name: config.name,
        password,
      });
    } catch (error) {
      const existingAfter = await users.findOne({ email: config.email });
      if (existingAfter?.role === "super_admin") {
        output.log(
          "NO-OP: Super Admin account already exists; no changes made."
        );
        return { created: false, alreadyExists: true };
      }
      throw error;
    }

    const persisted = await users.findOne({ email: config.email });
    if (!persisted || persisted.role !== "super_admin") {
      throw new SuperAdminSetupConfigurationError(
        "Super Admin account verification failed; refusing to claim success."
      );
    }
    output.log("SUCCESS: Super Admin account created.");
    return { created: true, alreadyExists: false };
  } finally {
    await client.close();
  }
}

const scriptPath = process.argv[1] ? resolve(process.argv[1]) : undefined;
if (scriptPath === fileURLToPath(import.meta.url)) {
  try {
    await runSuperAdminSetup();
  } catch (error) {
    console.error(safeError(error));
    process.exitCode = 1;
  }
}
