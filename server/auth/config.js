import { emailAdapterIsConfigured } from "./email-verification.js";
import { SENSITIVE_SESSION_FRESH_AGE_SECONDS } from "./role-permissions.js";

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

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
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 5000,
  socketTimeoutMS: 10000,
  waitQueueTimeoutMS: 5000,
});

export function getMongoClientOptions() {
  return { ...MONGO_CLIENT_OPTIONS };
}

export function getServerConfig(env = process.env) {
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
  if (env.NODE_ENV === "production" && !frontendOrigin.startsWith("https://")) {
    throw new Error("Production FRONTEND_ORIGIN must use HTTPS");
  }

  const secret = requiredValue(env, "BETTER_AUTH_SECRET");
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("BETTER_AUTH_SECRET must be at least 32 bytes");
  }

  return {
    authUrl,
    databaseName: requiredValue(env, "MONGODB_DB_NAME"),
    emailProvider: optionalEmailProvider(env),
    frontendOrigin,
    isProduction: env.NODE_ENV === "production",
    mongoUri: requiredValue(env, "MONGODB_URI"),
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
