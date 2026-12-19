import { MongoClient } from "mongodb";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Offline migration for Phase 1.2: legacy `operator` and `viewer` accounts
// become `user`. Dry-run by default; --apply requires explicit confirmation.
// This script is NOT executed by the application and has not been run
// against any database. It never deletes users, accounts, sessions, or
// resets passwords; it only updates the `role` field on affected users.

const REQUIRED_ENV = [
  "ROLE_MIGRATION_MONGODB_URI",
  "ROLE_MIGRATION_DB_NAME",
  "ROLE_MIGRATION_ALLOWED_HOST",
  "ROLE_MIGRATION_EXPECTED_REPLICA_SET",
];
const CONFIRMATION = "I_CONFIRM_ROLE_MIGRATION";
export const LEGACY_ROLE_MAP = Object.freeze({
  operator: "user",
  viewer: "user",
});
export const LEGACY_ROLES = Object.freeze(Object.keys(LEGACY_ROLE_MAP));
export const ACTIVE_ROLES = Object.freeze(["super_admin", "admin", "user"]);
const SAFE_DATABASE_PATTERNS = [
  /^global_sms_development(?:_[a-z0-9_]+)?$/,
  /^global_sms_dev(?:_[a-z0-9_]+)?$/,
  /^global_sms_staging(?:_[a-z0-9_]+)?$/,
  /^global_sms_poc(?:_[a-z0-9_]+)?$/,
  /^global_sms_test(?:_[a-z0-9_]+)?$/,
];

export class RoleMigrationConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = "RoleMigrationConfigurationError";
  }
}

export function parseMigrationArgs(args) {
  const allowed = new Set(["--dry-run", "--apply"]);
  if (args.some((argument) => !allowed.has(argument))) {
    throw new RoleMigrationConfigurationError(
      "Only --dry-run and --apply are supported."
    );
  }
  if (args.includes("--dry-run") && args.includes("--apply")) {
    throw new RoleMigrationConfigurationError(
      "Choose either --dry-run or --apply, not both."
    );
  }
  if (args.filter((argument) => argument === "--apply").length > 1) {
    throw new RoleMigrationConfigurationError("--apply may be specified once.");
  }
  if (args.filter((argument) => argument === "--dry-run").length > 1) {
    throw new RoleMigrationConfigurationError("--dry-run may be specified once.");
  }
  return { apply: args.includes("--apply") };
}

export function getMigrationConfig(env = process.env, args = []) {
  const missing = REQUIRED_ENV.filter((key) => !env[key]?.trim());
  if (missing.length) {
    throw new RoleMigrationConfigurationError(
      `Missing required role migration configuration: ${missing.join(", ")}`
    );
  }
  const { apply } = parseMigrationArgs(args);
  const uri = env.ROLE_MIGRATION_MONGODB_URI;
  const databaseName = env.ROLE_MIGRATION_DB_NAME;
  const allowedHost = env.ROLE_MIGRATION_ALLOWED_HOST.toLowerCase();

  if (!SAFE_DATABASE_PATTERNS.some((pattern) => pattern.test(databaseName))) {
    throw new RoleMigrationConfigurationError(
      "Role migration database must be an explicit non-production database (development, dev, staging, poc, or test)."
    );
  }
  if (
    !env.NODE_ENV ||
    env.NODE_ENV === "production"
  ) {
    throw new RoleMigrationConfigurationError(
      "Role migration must not run with NODE_ENV=production."
    );
  }
  if (apply && env.ROLE_MIGRATION_CONFIRMATION !== CONFIRMATION) {
    throw new RoleMigrationConfigurationError(
      `Applying the migration requires ROLE_MIGRATION_CONFIRMATION=${CONFIRMATION}.`
    );
  }

  let parsedUri;
  try {
    parsedUri = new URL(uri);
  } catch {
    throw new RoleMigrationConfigurationError(
      "ROLE_MIGRATION_MONGODB_URI is invalid."
    );
  }
  if (!["mongodb:", "mongodb+srv:"].includes(parsedUri.protocol)) {
    throw new RoleMigrationConfigurationError(
      "ROLE_MIGRATION_MONGODB_URI must use the MongoDB protocol."
    );
  }
  if (parsedUri.hostname.toLowerCase() !== allowedHost) {
    throw new RoleMigrationConfigurationError(
      "Role migration URI host does not match the exact allowed host."
    );
  }
  const uriDatabase = decodeURIComponent(parsedUri.pathname.replace(/^\/+/, ""));
  if (uriDatabase && uriDatabase !== databaseName) {
    throw new RoleMigrationConfigurationError(
      "Role migration URI database does not match the explicit target database."
    );
  }

  return {
    apply,
    allowedHost,
    databaseName,
    expectedReplicaSet: env.ROLE_MIGRATION_EXPECTED_REPLICA_SET,
    uri,
  };
}

// Pure summary computation over user records `{ role }`. Only role strings
// are inspected; no personal data is returned.
export function summarizeRoles(users) {
  const counts = { operator: 0, viewer: 0, user: 0, admin: 0, super_admin: 0 };
  const unknown = {};
  let missing = 0;
  for (const user of users) {
    const role = user?.role;
    if (role === undefined || role === null || role === "") {
      missing += 1;
    } else if (Object.hasOwn(counts, role)) {
      counts[role] += 1;
    } else {
      unknown[String(role)] = (unknown[String(role)] ?? 0) + 1;
    }
  }
  const affected = counts.operator + counts.viewer;
  return {
    total: users.length,
    counts,
    affected,
    plans: {
      "operator -> user": counts.operator,
      "viewer -> user": counts.viewer,
    },
    unknown,
    missing,
    ready: Object.keys(unknown).length === 0 && missing === 0,
  };
}

function safeError(error) {
  if (error instanceof RoleMigrationConfigurationError) return error.message;
  if (error?.code === 11000) return "Role migration stopped on a duplicate key error.";
  return `Role migration stopped safely (${error?.name ?? "Error"}).`;
}

export async function runRoleMigration({
  env = process.env,
  args = process.argv.slice(2),
  MongoClientClass = MongoClient,
  output = console,
} = {}) {
  const config = getMigrationConfig(env, args);
  const client = new MongoClientClass(config.uri, {
    appName: "global-sms-role-migration",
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
      throw new RoleMigrationConfigurationError(
        "MongoDB did not identify as the expected writable replica set."
      );
    }

    const database = client.db(config.databaseName);
    const users = database.collection("user");
    const allUsers = await users.find({}, { projection: { role: 1 } }).toArray();
    const summary = summarizeRoles(allUsers);

    output.log(
      `Role summary: total=${summary.total} operator=${summary.counts.operator} viewer=${summary.counts.viewer} user=${summary.counts.user} admin=${summary.counts.admin} super_admin=${summary.counts.super_admin} unknown=${Object.keys(summary.unknown).length} missing=${summary.missing}`
    );
    output.log(
      `Planned changes: operator -> user (${summary.plans["operator -> user"]}), viewer -> user (${summary.plans["viewer -> user"]})`
    );
    output.log(
      "Backup recommendation: export the affected users ({_id, email, role}) or run mongodump for the database before applying; rollback requires restoring each account's original role from that backup."
    );

    if (!summary.ready) {
      throw new RoleMigrationConfigurationError(
        "Found roles outside the known role set; refusing to modify accounts until they are reviewed."
      );
    }

    if (!config.apply) {
      output.log("DRY RUN: no database changes made. Re-run with --apply and explicit confirmation to migrate legacy roles.");
      return { applied: false, summary, modified: 0 };
    }

    let modified = 0;
    let alreadyUser = 0;
    const affected = await users
      .find(
        { role: { $in: LEGACY_ROLES } },
        { projection: { _id: 1, role: 1 } }
      )
      .toArray();
    for (const user of affected) {
      const result = await users.updateOne(
        { _id: user._id, role: user.role },
        { $set: { role: LEGACY_ROLE_MAP[user.role] } }
      );
      if (result.modifiedCount === 1) {
        modified += 1;
      } else {
        alreadyUser += 1;
      }
    }
    output.log(
      `SUCCESS: migrated ${modified} legacy account(s) to role user; ${alreadyUser} changed concurrently.`
    );
    return { applied: true, summary, modified };
  } finally {
    await client.close();
  }
}

const scriptPath = process.argv[1] ? resolve(process.argv[1]) : undefined;
if (scriptPath === fileURLToPath(import.meta.url)) {
  try {
    await runRoleMigration();
  } catch (error) {
    console.error(safeError(error));
    process.exitCode = 1;
  }
}
