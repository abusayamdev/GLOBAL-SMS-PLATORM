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

function invitationExpirationHours(env) {
  const raw = env.INVITATION_EXPIRATION_HOURS;
  if (raw === undefined) return 48;
  if (typeof raw !== "string" || raw.trim() === "") {
    throw new Error("INVITATION_EXPIRATION_HOURS must be a positive whole number.");
  }
  const hours = Number(raw);
  if (
    !Number.isSafeInteger(hours) ||
    hours < 1 ||
    !Number.isSafeInteger(hours * 60 * 60 * 1000) ||
    hours * 60 * 60 * 1000 > 8.64e15
  ) {
    throw new Error("INVITATION_EXPIRATION_HOURS must be a positive whole number.");
  }
  return hours;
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

function redemptionLeaseMinutes(env) {
  const raw = env.INVITATION_REDEMPTION_LEASE_MINUTES;
  if (raw === undefined || raw.trim() === "") return 10;
  const minutes = Number(raw);
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 60) {
    throw new Error(
      "INVITATION_REDEMPTION_LEASE_MINUTES must be a whole number between 1 and 60."
    );
  }
  return minutes;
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
    legacyAdminEmail: requiredValue(env, "ADMIN_EMAIL").toLowerCase(),
    authUrl,
    databaseName: requiredValue(env, "MONGODB_DB_NAME"),
    emailProvider: optionalEmailProvider(env),
    frontendOrigin,
    isProduction: env.NODE_ENV === "production",
    invitationExpirationHours: invitationExpirationHours(env),
    invitationRedemptionLeaseMinutes: redemptionLeaseMinutes(env),
    mongoUri: requiredValue(env, "MONGODB_URI"),
    secret,
  };
}

export function createAuthOptions(
  config,
  database,
  { adminPlugin, adminPluginOptions, signupGate, emailVerificationAdapter } = {}
) {
  // Fail-closed default: without the invitation signup gate, Better Auth
  // public sign-up stays disabled. When the gate is supplied (production
  // wiring in auth.js), disableSignUp is relaxed only for server-side calls
  // made inside a reserved invitation redemption; the gate hooks reject
  // every other account-creation path and the Express layer blocks the
  // public HTTP sign-up route entirely. See DECISIONS.md D-019.
  const gatedSignup = Boolean(signupGate);
  const emailDeliveryConfigured = emailAdapterIsConfigured(emailVerificationAdapter);
  return {
    appName: "Global SMS Management Platform",
    baseURL: config.authUrl,
    trustedOrigins: [config.frontendOrigin],
    database,
    emailAndPassword: {
      enabled: true,
      disableSignUp: !gatedSignup,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
    },
    emailVerification: {
      sendOnSignUp: false,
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
