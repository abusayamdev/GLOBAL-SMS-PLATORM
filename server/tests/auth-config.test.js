import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { admin } from "better-auth/plugins";
import {
  createAuthOptions,
  getMongoClientOptions,
  getServerConfig,
  MONGO_CLIENT_OPTIONS,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "../auth/config.js";
import {
  createEmailVerificationAdapterFromConfig,
  createMockEmailVerificationAdapter,
  emailAdapterIsConfigured,
} from "../auth/email-verification.js";
import { createSignupGateHooks } from "../auth/signup-gate.js";
import {
  getBetterAuthAdminOptions,
  hasPermission,
  isPermission,
  ROLES,
} from "../auth/role-permissions.js";

const validEnvironment = {
  NODE_ENV: "production",
  DATABASE_ENVIRONMENT: "production",
  MONGODB_URI: "mongodb://localhost:27017",
  MONGODB_DB_NAME: "global_sms_production",
  BETTER_AUTH_SECRET: "a-secure-test-secret-with-at-least-32-bytes",
  BETTER_AUTH_URL: "https://app.example.test",
  FRONTEND_ORIGIN: "https://app.example.test",
};

const validDevelopmentEnvironment = {
  ...validEnvironment,
  NODE_ENV: "development",
  DATABASE_ENVIRONMENT: "development",
  MONGODB_DB_NAME: "GLOBALMessage",
  BETTER_AUTH_URL: "http://app.example.test",
  FRONTEND_ORIGIN: "http://app.example.test",
};

describe("authentication configuration", () => {
  it("requires a complete production environment and matching origins", () => {
    const config = getServerConfig(validEnvironment);

    assert.equal(Object.hasOwn(config, "legacyAdminEmail"), false);
    assert.equal(Object.hasOwn(config, "invitationExpirationHours"), false);
    assert.equal(Object.hasOwn(config, "invitationRedemptionLeaseMinutes"), false);
    assert.equal(Object.hasOwn(config, "trustPlatformClientIp"), false);
    assert.equal(config.isProduction, true);
    assert.equal(config.databaseEnvironment, "production");
    assert.equal(config.databaseName, "global_sms_production");
    assert.throws(
      () => getServerConfig({ ...validEnvironment, BETTER_AUTH_SECRET: "short" }),
      /at least 32 bytes/
    );
    assert.throws(
      () =>
        getServerConfig({
          ...validEnvironment,
          BETTER_AUTH_URL: "https://api.example.test",
        }),
      /must match FRONTEND_ORIGIN/
    );
    assert.throws(
      () =>
        getServerConfig({
          ...validEnvironment,
          BETTER_AUTH_URL: "http://app.example.test",
          FRONTEND_ORIGIN: "http://app.example.test",
        }),
      /must use HTTPS/
    );
  });

  it("fails closed without the signup gate and keeps verification off without a provider", () => {
    const config = getServerConfig(validEnvironment);
    const options = createAuthOptions(config, {}, {});

    assert.equal(options.secret, validEnvironment.BETTER_AUTH_SECRET);
    assert.equal(options.emailAndPassword.enabled, true);
    assert.equal(options.emailAndPassword.disableSignUp, true);
    // No email provider configured: verification is not required and
    // nothing claims a verification email is sent.
    assert.equal(options.emailAndPassword.requireEmailVerification, false);
    assert.equal(options.emailAndPassword.autoSignIn, true);
    assert.equal(options.emailVerification.sendOnSignUp, false);
    assert.equal(options.emailVerification.sendVerificationEmail, undefined);
    assert.deepEqual(options.trustedOrigins, ["https://app.example.test"]);
    assert.equal(options.rateLimit.enabled, true);
    assert.equal(options.rateLimit.storage, "database");
    assert.equal(options.advanced.defaultCookieAttributes.httpOnly, true);
    assert.equal(options.advanced.defaultCookieAttributes.secure, true);
    assert.equal(options.advanced.defaultCookieAttributes.sameSite, "lax");
    assert.equal(options.session.freshAge, 300);
  });

  it("enforces gated public signup rules when the gate is supplied", () => {
    const config = getServerConfig({
      ...validEnvironment,
      EMAIL_PROVIDER: "mock",
    });
    assert.equal(config.emailProvider, "mock");

    const ungated = createAuthOptions(config, {}, {});
    assert.equal(ungated.emailAndPassword.disableSignUp, true);
    assert.equal(ungated.hooks, undefined);
    assert.equal(ungated.databaseHooks, undefined);

    const signupGate = createSignupGateHooks();
    const gated = createAuthOptions(config, {}, {
      signupGate,
      emailVerificationAdapter: createMockEmailVerificationAdapter(),
    });
    assert.equal(gated.emailAndPassword.disableSignUp, false);
    // With a configured adapter, verification is required and no sign-up
    // session is created.
    assert.equal(gated.emailAndPassword.requireEmailVerification, true);
    assert.equal(gated.emailAndPassword.autoSignIn, false);
    assert.equal(gated.emailAndPassword.minPasswordLength, PASSWORD_MIN_LENGTH);
    assert.equal(gated.emailAndPassword.maxPasswordLength, PASSWORD_MAX_LENGTH);
    assert.equal(gated.emailVerification.sendOnSignUp, true);
    assert.equal(gated.emailVerification.autoSignInAfterVerification, false);
    assert.equal(typeof gated.emailVerification.sendVerificationEmail, "function");
    assert.equal(gated.hooks.before, signupGate.beforeHook);
    assert.equal(gated.databaseHooks, signupGate.databaseHooks);
    assert.deepEqual(gated.rateLimit.customRules["/sign-up/email"], {
      window: 60,
      max: 5,
    });
    assert.deepEqual(gated.rateLimit.customRules["/send-verification-email"], {
      window: 60,
      max: 3,
    });

    const productionMock = getServerConfig({
      ...validEnvironment,
      EMAIL_PROVIDER: " MOCK ",
    });
    assert.equal(productionMock.emailProvider, "mock");
    assert.equal(productionMock.isProduction, true);
    assert.equal(
      emailAdapterIsConfigured(
        createEmailVerificationAdapterFromConfig(productionMock)
      ),
      false
    );
    const developmentMock = getServerConfig({
      ...validDevelopmentEnvironment,
      EMAIL_PROVIDER: "mock",
    });
    assert.equal(
      emailAdapterIsConfigured(
        createEmailVerificationAdapterFromConfig(developmentMock)
      ),
      true
    );
  });

  it("requires explicit matching environment identity and fails closed on unknown environments", () => {
    assert.equal(
      getServerConfig(validDevelopmentEnvironment).databaseEnvironment,
      "development"
    );
    assert.equal(
      getServerConfig(validDevelopmentEnvironment).databaseName,
      "GLOBALMessage"
    );
    assert.throws(
      () => {
        const env = { ...validEnvironment };
        delete env.DATABASE_ENVIRONMENT;
        return getServerConfig(env);
      },
      /Missing required environment variable: DATABASE_ENVIRONMENT/
    );
    assert.throws(
      () =>
        getServerConfig({
          ...validEnvironment,
          NODE_ENV: "staging",
          DATABASE_ENVIRONMENT: "staging",
        }),
      /NODE_ENV must be exactly development or production/
    );
    assert.throws(
      () =>
        getServerConfig({
          ...validEnvironment,
          DATABASE_ENVIRONMENT: "production",
          NODE_ENV: "development",
          BETTER_AUTH_URL: "http://app.example.test",
          FRONTEND_ORIGIN: "http://app.example.test",
        }),
      /DATABASE_ENVIRONMENT must match NODE_ENV/
    );
    assert.throws(
      () =>
        getServerConfig({
          ...validEnvironment,
          DATABASE_ENVIRONMENT: "staging",
        }),
      /DATABASE_ENVIRONMENT must be exactly development or production/
    );
  });

  it("separates development and production database targets without relying on names alone", () => {
    const development = getServerConfig({
      ...validDevelopmentEnvironment,
      MONGODB_DB_NAME: "global_sms_development",
    });
    assert.equal(development.databaseEnvironment, "development");
    assert.equal(development.databaseName, "global_sms_development");
    assert.equal(development.isProduction, false);

    assert.throws(
      () =>
        getServerConfig({
          ...validDevelopmentEnvironment,
          MONGODB_DB_NAME: "global_sms_production",
        }),
      /cannot use a production-looking database name/
    );
    for (const developmentName of [
      "GLOBALMessage",
      "globalmessage",
      "global_sms_development",
      "global_sms_test",
      "global_sms_staging",
    ]) {
      assert.throws(
        () =>
          getServerConfig({
            ...validEnvironment,
            MONGODB_DB_NAME: developmentName,
          }),
        /cannot use a development database target/,
        `production must reject ${developmentName}`
      );
    }
    assert.throws(
      () =>
        getServerConfig({
          ...validDevelopmentEnvironment,
          MONGODB_DB_NAME: "not valid db name!",
        }),
      /unsupported characters/
    );
  });

  it("fails clearly on missing database configuration and rejects mismatched URI paths without echoing credentials", () => {
    for (const field of ["MONGODB_URI", "MONGODB_DB_NAME", "NODE_ENV"]) {
      const env = { ...validEnvironment };
      delete env[field];
      assert.throws(
        () => getServerConfig(env),
        new RegExp(field === "MONGODB_DB_NAME" || field === "MONGODB_URI"
          ? `Missing required environment variable: ${field}`
          : "NODE_ENV must be exactly development or production")
      );
    }

    const invalidUri = "mongodb://user:super-secret-value@";
    try {
      getServerConfig({ ...validEnvironment, MONGODB_URI: invalidUri });
      assert.fail("invalid URI must be rejected");
    } catch (error) {
      assert.match(error.message, /valid MongoDB connection string/);
      assert.equal(error.message.includes("super-secret-value"), false);
    }

    const mismatchUri = "mongodb://user:super-secret-value@localhost:27017/other_db";
    try {
      getServerConfig({ ...validEnvironment, MONGODB_URI: mismatchUri });
      assert.fail("mismatched database path must be rejected");
    } catch (error) {
      assert.match(
        error.message,
        /MONGODB_URI must not select a different database than MONGODB_DB_NAME/
      );
      assert.equal(error.message.includes("super-secret-value"), false);
      assert.equal(error.message.includes("other_db"), false);
    }

    assert.throws(
      () =>
        getServerConfig({
          ...validEnvironment,
          MONGODB_URI: "https://localhost:27017",
        }),
      /MongoDB protocol/
    );
    const matchingUri = getServerConfig({
      ...validEnvironment,
      MONGODB_URI:
        "mongodb+srv://user:super-secret-value@example.mongodb.net/global_sms_production?retryWrites=true",
    });
    assert.equal(matchingUri.databaseName, "global_sms_production");
    assert.equal(matchingUri.databaseEnvironment, "production");
  });

  it("bounds MongoDB client timeouts for serverless execution", () => {
    const options = getMongoClientOptions();
    assert.deepEqual(options, MONGO_CLIENT_OPTIONS);
    assert.equal(options.serverSelectionTimeoutMS <= 10_000, true);
    assert.equal(options.connectTimeoutMS <= 10_000, true);
    assert.equal(options.socketTimeoutMS <= 30_000, true);
    assert.equal(options.waitQueueTimeoutMS <= 10_000, true);
    for (const value of Object.values(options)) {
      assert.equal(Number.isSafeInteger(value) && value > 0, true);
    }
  });

  it("configures Better Auth with explicit custom roles and no ID bypass", () => {
    const config = getServerConfig(validEnvironment);
    const adminOptions = getBetterAuthAdminOptions();
    const authOptions = createAuthOptions(config, {}, {
      adminPlugin: admin,
      adminPluginOptions: adminOptions,
    });

    assert.deepEqual(Object.keys(adminOptions.roles), [...ROLES]);
    assert.equal(adminOptions.defaultRole, "user");
    assert.deepEqual(adminOptions.adminRoles, ["super_admin"]);
    assert.equal(Object.hasOwn(adminOptions, "adminUserIds"), false);
    assert.equal(authOptions.plugins.length, 1);
    assert.equal(hasPermission("admin", "roles.assign"), false);
    assert.equal(hasPermission("super_admin", "roles.assign"), true);
    assert.equal(isPermission("invitations.manage"), false);
  });
});
