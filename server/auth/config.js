import { emailAdapterIsConfigured } from "./email-verification.js";
import { SENSITIVE_SESSION_FRESH_AGE_SECONDS } from "./role-permissions.js";

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const DATABASE_ENVIRONMENTS = Object.freeze([
  "development",
  "production",
]);

// Owner-confirmed dedicated development database (Phase 1.5A, 2026-12-19).
// This constant is only a secondary production guard: environment identity is
// established by explicit NODE_ENV + DATABASE_ENVIRONMENT values, never by a
// database name alone.
export const OWNER_APPROVED_DEVELOPMENT_DATABASES = Object.freeze([
  "GLOBALMessage",
]);

const DEVELOPMENT_DATABASE_NAME_TOKENS = Object.freeze([
  "dev",
  "development",
  "demo",
  "local",
  "staging",
  "poc",
  "test",
]);

function requiredValue(env, name) {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function parseOrigin(value, name) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid HTTP(S) origin`);
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(`${name} must be a valid HTTP(S) origin`);
  }

  return url.origin;
}

function optionalEmailProvider(env) {
  const raw = env.EMAIL_PROVIDER;
  if (raw === undefined || raw.trim() === "") return null;
  const value = raw.trim().toLowerCase();
  if (!/^[a-z0-9_-]+$/.test(value)) {
    throw new Error("EMAIL_PROVIDER must be a valid provider identifier.");
  }
  return value;
}

export const MONGO_CLIENT_OPTIONS = Object.freeze({
  serverSelectionTimeoutMS: 10000,
  connectTimeoutMS: 10000,
  socketTimeoutMS: 30000,
  waitQueueTimeoutMS: 10000,
});

export function getMongoClientOptions() {
  return { ...MONGO_CLIENT_OPTIONS };
}

function databaseNameTokens(name) {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function isProductionLookingDatabaseName(name) {
  const lower = name.toLowerCase();
  if (lower.includes("production")) return true;
  return databaseNameTokens(name).some(
    (token) => token === "prod" || token === "production"
  );
}

function isOwnerApprovedDevelopmentDatabase(name) {
  return OWNER_APPROVED_DEVELOPMENT_DATABASES.some(
    (approved) => approved.toLowerCase() === name.toLowerCase()
  );
}

function isDevelopmentLookingDatabaseName(name) {
  const lower = name.toLowerCase();
  if (
    lower === "globalmessage" ||
    lower.startsWith("globalmessage_") ||
    lower.startsWith("globalmessage-")
  ) {
    return true;
  }
  if (/^global_sms_(?:development|dev|demo|local|staging|poc|test)/i.test(name)) {
    return true;
  }
  return databaseNameTokens(name).some((token) =>
    DEVELOPMENT_DATABASE_NAME_TOKENS.includes(token)
  );
}

function parseMongoConnectionString(uri) {
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("MONGODB_URI must be a valid MongoDB connection string");
  }
  if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
    throw new Error("MONGODB_URI must use the MongoDB protocol");
  }
  if (!parsed.hostname) {
    throw new Error("MONGODB_URI must include a MongoDB host");
  }
  let uriDatabase = "";
  try {
    uriDatabase = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  } catch {
    throw new Error("MONGODB_URI must be a valid MongoDB connection string");
  }
  return { hostname: parsed.hostname.toLowerCase(), uriDatabase };
}

// Environment identity is explicit (NODE_ENV must match DATABASE_ENVIRONMENT).
// Database-name checks below are defense-in-depth only, never the sole signal.
export function resolveDatabaseTarget(env = process.env) {
  const nodeEnvironment = env.NODE_ENV?.trim();
  if (!DATABASE_ENVIRONMENTS.includes(nodeEnvironment)) {
    throw new Error(
      "NODE_ENV must be exactly development or production; unknown environments are refused."
    );
  }
  const databaseEnvironment = requiredValue(env, "DATABASE_ENVIRONMENT");
  if (!DATABASE_ENVIRONMENTS.includes(databaseEnvironment)) {
    throw new Error(
      "DATABASE_ENVIRONMENT must be exactly development or production; unknown environments are refused."
    );
  }
  if (databaseEnvironment !== nodeEnvironment) {
    throw new Error(
      "DATABASE_ENVIRONMENT must match NODE_ENV; cross-environment targets are refused."
    );
  }

  const databaseName = requiredValue(env, "MONGODB_DB_NAME");
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(databaseName)) {
    throw new Error(
      "MONGODB_DB_NAME contains unsupported characters; refusing the database target."
    );
  }

  if (databaseEnvironment === "development") {
    if (isProductionLookingDatabaseName(databaseName)) {
      throw new Error(
        "Development environment cannot use a production-looking database name."
      );
    }
  } else {
    if (
      isOwnerApprovedDevelopmentDatabase(databaseName) ||
      isDevelopmentLookingDatabaseName(databaseName)
    ) {
      throw new Error(
        "Production environment cannot use a development database target."
      );
    }
  }

  const mongoUri = requiredValue(env, "MONGODB_URI");
  const { hostname, uriDatabase } = parseMongoConnectionString(mongoUri);
  if (uriDatabase && uriDatabase !== databaseName) {
    throw new Error(
      "MONGODB_URI must not select a different database than MONGODB_DB_NAME."
    );
  }

  return {
    databaseEnvironment,
    databaseName,
    mongoHost: hostname,
    mongoUri,
  };
}

export function getServerConfig(env = process.env) {
  const target = resolveDatabaseTarget(env);
  const isProduction = target.databaseEnvironment === "production";

  const frontendOrigin = parseOrigin(
    requiredValue(env, "FRONTEND_ORIGIN"),
    "FRONTEND_ORIGIN"
  );
  const authUrl = parseOrigin(
    requiredValue(env, "BETTER_AUTH_URL"),
    "BETTER_AUTH_URL"
  );

  if (authUrl !== frontendOrigin) {
    throw new Error("BETTER_AUTH_URL must match FRONTEND_ORIGIN");
  }
  if (isProduction && !frontendOrigin.startsWith("https://")) {
    throw new Error("Production FRONTEND_ORIGIN must use HTTPS");
  }

  const secret = requiredValue(env, "BETTER_AUTH_SECRET");
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("BETTER_AUTH_SECRET must be at least 32 bytes");
  }

  return {
    authUrl,
    databaseEnvironment: target.databaseEnvironment,
    databaseName: target.databaseName,
    emailProvider: optionalEmailProvider(env),
    frontendOrigin,
    isProduction,
    mongoUri: target.mongoUri,
    secret,
  };
}

export function createAuthOptions(
  config,
  database,
  { adminPlugin, adminPluginOptions, signupGate, emailVerificationAdapter } = {}
) {
  // Fail-closed default: without the signup gate hooks, Better Auth public
  // sign-up stays disabled. When the gate is supplied (wiring in auth.js),
  // public sign-up is served by Better Auth with the default "user" role
  // forced server-side and privileged fields rejected; all other
  // account-creation paths remain blocked. See DECISIONS.md D-019, D-021, D-024.
  const gatedSignup = Boolean(signupGate);
  const emailDeliveryConfigured = emailAdapterIsConfigured(emailVerificationAdapter);
  return {
    appName: "Global SMS Management Platform",
    baseURL: config.authUrl,
    ...(config.secret ? { secret: config.secret } : {}),
    trustedOrigins: [config.frontendOrigin],
    database,
    // Email verification is required only when a delivery adapter is
    // actually configured (Phase 1.1). Without one, accounts are created
    // unverified and may sign in; nothing claims an email was sent. When
    // verification is required, no session is created at sign-up.
    emailAndPassword: {
      enabled: true,
      disableSignUp: !gatedSignup,
      requireEmailVerification: emailDeliveryConfigured,
      autoSignIn: !emailDeliveryConfigured,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
    },
    emailVerification: {
      sendOnSignUp: emailDeliveryConfigured,
      autoSignInAfterVerification: false,
      expiresIn: 60 * 60,
      ...(emailDeliveryConfigured
        ? {
            sendVerificationEmail: async (data, request) =>
              emailVerificationAdapter.sendVerificationEmail(data, request),
          }
        : {}),
    },
    ...(gatedSignup
      ? {
          hooks: { before: signupGate.beforeHook },
          databaseHooks: signupGate.databaseHooks,
        }
      : {}),
    plugins: adminPlugin ? [adminPlugin(adminPluginOptions)] : [],
    session: {
      freshAge: SENSITIVE_SESSION_FRESH_AGE_SECONDS,
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": {
          window: 60,
          max: 5,
        },
        "/sign-up/email": {
          window: 60,
          max: 5,
        },
        "/send-verification-email": {
          window: 60,
          max: 3,
        },
      },
    },
    advanced: {
      useSecureCookies: config.isProduction,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: config.isProduction,
        path: "/",
      },
    },
  };
}
