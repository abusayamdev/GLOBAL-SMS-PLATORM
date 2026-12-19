import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { admin } from "better-auth/plugins";
import {
  createAuthOptions,
  getServerConfig,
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
  ROLES,
} from "../auth/role-permissions.js";

const validEnvironment = {
  NODE_ENV: "production",
  MONGODB_URI: "mongodb://localhost:27017",
  MONGODB_DB_NAME: "global_sms_test",
  BETTER_AUTH_SECRET: "a-secure-test-secret-with-at-least-32-bytes",
  BETTER_AUTH_URL: "https://app.example.test",
  FRONTEND_ORIGIN: "https://app.example.test",
  ADMIN_EMAIL: "Admin@Example.Test",
};

describe("authentication configuration", () => {
  it("requires a complete production environment and matching origins", () => {
    const config = getServerConfig(validEnvironment);

    assert.equal(config.legacyAdminEmail, "admin@example.test");
    assert.equal(config.isProduction, true);
    assert.equal(config.invitationExpirationHours, 48);
    assert.equal(
      getServerConfig({
        ...validEnvironment,
        INVITATION_EXPIRATION_HOURS: "72",
      }).invitationExpirationHours,
      72
    );
    assert.throws(
      () =>
        getServerConfig({
          ...validEnvironment,
          INVITATION_EXPIRATION_HOURS: "0",
        }),
      /positive whole number/
    );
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

  it("disables registration and configures secure, database-backed sessions and rate limits", () => {
    const config = getServerConfig(validEnvironment);
    const options = createAuthOptions(config, {}, {});

    assert.equal(options.emailAndPassword.enabled, true);
    assert.equal(options.emailAndPassword.disableSignUp, true);
    assert.equal(options.emailAndPassword.requireEmailVerification, true);
    assert.deepEqual(options.trustedOrigins, ["https://app.example.test"]);
    assert.equal(options.rateLimit.enabled, true);
    assert.equal(options.rateLimit.storage, "database");
    assert.equal(options.advanced.defaultCookieAttributes.httpOnly, true);
    assert.equal(options.advanced.defaultCookieAttributes.secure, true);
    assert.equal(options.advanced.defaultCookieAttributes.sameSite, "lax");
    assert.equal(options.session.freshAge, 300);
  });

  it("fails closed without the signup gate and enforces gated signup rules with it", () => {
    const config = getServerConfig({
      ...validEnvironment,
      EMAIL_PROVIDER: "mock",
    });
    assert.equal(config.emailProvider, "mock");
    assert.equal(config.invitationRedemptionLeaseMinutes, 10);
    assert.throws(
      () =>
        getServerConfig({
          ...validEnvironment,
          INVITATION_REDEMPTION_LEASE_MINUTES: "0",
        }),
      /whole number between 1 and 60/
    );

    const ungated = createAuthOptions(config, {}, {});
    assert.equal(ungated.emailAndPassword.disableSignUp, true);
    assert.equal(ungated.hooks, undefined);
    assert.equal(ungated.databaseHooks, undefined);

    const signupGate = createSignupGateHooks({
      resolveReservation: async () => null,
    });
    const gated = createAuthOptions(config, {}, {
      signupGate,
      emailVerificationAdapter: createMockEmailVerificationAdapter(),
    });
    assert.equal(gated.emailAndPassword.disableSignUp, false);
    assert.equal(gated.emailAndPassword.requireEmailVerification, true);
    assert.equal(gated.emailAndPassword.autoSignIn, false);
    assert.equal(gated.emailAndPassword.minPasswordLength, PASSWORD_MIN_LENGTH);
    assert.equal(gated.emailAndPassword.maxPasswordLength, PASSWORD_MAX_LENGTH);
    assert.equal(gated.emailVerification.sendOnSignUp, false);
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
      ...validEnvironment,
      NODE_ENV: "development",
      BETTER_AUTH_URL: "http://app.example.test",
      FRONTEND_ORIGIN: "http://app.example.test",
      EMAIL_PROVIDER: "mock",
    });
    assert.equal(
      emailAdapterIsConfigured(
        createEmailVerificationAdapterFromConfig(developmentMock)
      ),
      true
    );
  });

  it("configures Better Auth with explicit custom roles and no ID bypass", () => {
    const config = getServerConfig(validEnvironment);
    const adminOptions = getBetterAuthAdminOptions();
    const authOptions = createAuthOptions(config, {}, {
      adminPlugin: admin,
      adminPluginOptions: adminOptions,
    });

    assert.deepEqual(Object.keys(adminOptions.roles), [...ROLES]);
    assert.equal(adminOptions.defaultRole, "viewer");
    assert.deepEqual(adminOptions.adminRoles, ["super_admin"]);
    assert.equal(Object.hasOwn(adminOptions, "adminUserIds"), false);
    assert.equal(authOptions.plugins.length, 1);
    assert.equal(hasPermission("admin", "roles.assign"), false);
    assert.equal(hasPermission("super_admin", "roles.assign"), true);
  });
});
