import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { MongoClient, ObjectId } from "mongodb";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { admin } from "better-auth/plugins";
import { fromNodeHeaders } from "better-auth/node";
import { createAuthOptions } from "../../auth/config.js";
import { createMockEmailVerificationAdapter } from "../../auth/email-verification.js";
import { getBetterAuthAdminOptions } from "../../auth/role-permissions.js";
import { createSignupGateHooks } from "../../auth/signup-gate.js";
import { requireAuthenticated } from "../../auth/authorization-middleware.js";
import { createUserRepository } from "../../auth/user-repository.js";
import { createInvitationAuditRepository } from "../../invitations/audit-repository.js";
import { createInvitationRateLimiter } from "../../invitations/rate-limiter.js";
import {
  createRecoveryService,
  createRedemptionService,
  createTrustedAuthHeaders,
} from "../../invitations/redemption-service.js";
import { createInvitationRepository } from "../../invitations/repository.js";
import { createInvitationService } from "../../invitations/service.js";
import { hashInvitationToken } from "../../invitations/token.js";

// Real-BA + real-MongoDB redemption verification (Phase 2.7.2).
// Guarded by the BETTER_AUTH_POC_* variables; without them the suite is
// skipped and nothing connects. It never loads .env files and never uses
// the application MONGODB_URI/MONGODB_DB_NAME. See the Phase 2.7.2 report
// for disposable replica-set setup instructions.

const REQUIRED_ENV = [
  "BETTER_AUTH_POC_MONGODB_URI",
  "BETTER_AUTH_POC_DB_NAME",
  "BETTER_AUTH_POC_ALLOWED_HOST",
  "BETTER_AUTH_POC_EXPECTED_REPLICA_SET",
  "BETTER_AUTH_POC_ENABLE_WRITES",
  "BETTER_AUTH_POC_CONFIRM_DISPOSABLE_DB",
];
const CONFIRMATION = "I_CONFIRM_DISPOSABLE_TEST_DATABASE";
const DB_NAME_PATTERN = /^global_sms_poc_[a-z0-9_]{3,48}$/;
const FRONTEND_ORIGIN = "http://localhost:3000";
const CREATOR_EMAIL = "creator@example.test";
const CREATOR_PASSWORD = randomBytes(24).toString("base64url");
const PASSWORD = "IntegrationPass123!";
// Test-only secret fallback so both BA instances in this process sign and
// verify cookies consistently without reading any .env file.
if (!process.env.BETTER_AUTH_SECRET) {
  process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("base64url");
}
const EXPECTED_EMPTY_COLLECTIONS = [
  "user",
  "session",
  "account",
  "verification",
  "rateLimit",
  "user_invitations",
  "invitation_operations",
  "invitation_rate_limits",
  "audit_events",
];

function loadConfig() {
  const provided = REQUIRED_ENV.filter((key) => process.env[key] !== undefined);
  if (provided.length === 0) return null;
  const missing = REQUIRED_ENV.filter((key) => !process.env[key]?.trim());
  if (missing.length) {
    throw new Error(`Missing dedicated PoC configuration: ${missing.join(", ")}`);
  }
  const databaseName = process.env.BETTER_AUTH_POC_DB_NAME;
  const allowedHost = process.env.BETTER_AUTH_POC_ALLOWED_HOST.toLowerCase();
  const uri = process.env.BETTER_AUTH_POC_MONGODB_URI;
  if (!DB_NAME_PATTERN.test(databaseName)) {
    throw new Error("PoC database name must match global_sms_poc_<lowercase_id>.");
  }
  if (process.env.BETTER_AUTH_POC_ENABLE_WRITES !== "1") {
    throw new Error("Explicit PoC write opt-in is missing.");
  }
  if (process.env.BETTER_AUTH_POC_CONFIRM_DISPOSABLE_DB !== CONFIRMATION) {
    throw new Error("Disposable database confirmation is missing.");
  }
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("Dedicated PoC MongoDB URI is invalid.");
  }
  if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
    throw new Error("Dedicated PoC URI must use MongoDB protocol.");
  }
  if (parsed.hostname.toLowerCase() !== allowedHost) {
    throw new Error("PoC URI host does not exactly match the pinned host.");
  }
  const uriDatabase = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  if (uriDatabase && uriDatabase !== databaseName) {
    throw new Error("PoC URI database does not match the explicit database name.");
  }
  const existingUri = process.env.MONGODB_URI;
  if (existingUri) {
    try {
      if (new URL(existingUri).hostname.toLowerCase() === parsed.hostname.toLowerCase()) {
        throw new Error("POC host matches the configured application MongoDB host.");
      }
    } catch (error) {
      if (error.message === "POC host matches the configured application MongoDB host.") {
        throw error;
      }
      throw new Error("Configured application MongoDB URI could not be safely compared.");
    }
  }
  if (process.env.MONGODB_DB_NAME === databaseName) {
    throw new Error("PoC database matches the configured application database.");
  }
  return {
    uri,
    databaseName,
    expectedReplicaSet: process.env.BETTER_AUTH_POC_EXPECTED_REPLICA_SET,
  };
}

const config = loadConfig();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForUniqueIndex(database, collectionName, field) {
  const end = Date.now() + 30_000;
  while (Date.now() < end) {
    try {
      const indexes = await database.collection(collectionName).listIndexes().toArray();
      if (indexes.some((index) => index.key?.[field] === 1 && index.unique === true)) {
        return indexes;
      }
    } catch (error) {
      if (error.code !== 26 && error.codeName !== "NamespaceNotFound") throw error;
    }
    await sleep(250);
  }
  throw new Error(`Required unique index ${collectionName}.${field} was not created.`);
}

let client;
let database;
let gatedAuth;
let invitationRepository;
let invitationService;
let redemptionService;
let recoveryService;
let userRepository;
let creatorId;
let emailAdapter;
let faults;
let signUpResults;
let operationSequence = 0;

function nextKey(prefix) {
  operationSequence += 1;
  return `${prefix}-operation-${operationSequence}`;
}

async function invite(email, assignedRole = "user", service = invitationService) {
  const created = await service.create({
    email,
    assignedRole,
    actorId: creatorId,
    requestId: nextKey("invite-request"),
    idempotencyKey: nextKey("invite"),
  });
  return {
    invitation: created.invitation,
    token: new URL(created.invitationUrl).hash.slice("#token=".length),
  };
}

function redeemInput(token, overrides = {}) {
  return {
    token,
    name: "Invited User",
    password: PASSWORD,
    requestId: nextKey("redeem-request"),
    idempotencyKey: nextKey("redeem"),
    ...overrides,
  };
}

async function usersByEmail(email) {
  const docs = await database.collection("user").find({ email }).toArray();
  return docs;
}

async function sessionsFor(userId) {
  const docs = await database.collection("session").find({}).toArray();
  return docs.filter((doc) => String(doc.userId) === String(userId));
}

describe(
  "real Better Auth + MongoDB invitation redemption (disposable replica set)",
  { skip: config === null },
  () => {
    before(async () => {
      client = new MongoClient(config.uri, {
        appName: "global-sms-phase-2-7-2-redemption-integration",
        connectTimeoutMS: 10_000,
        serverSelectionTimeoutMS: 10_000,
      });
      await client.connect();
      const hello = await client.db("admin").command({ hello: 1 });
      if (
        typeof hello.setName !== "string" ||
        hello.setName !== config.expectedReplicaSet ||
        hello.isWritablePrimary !== true ||
        !Number.isInteger(hello.maxWireVersion) ||
        hello.maxWireVersion < 7
      ) {
        throw new Error("MongoDB did not positively identify as the expected writable replica set.");
      }

      database = client.db(config.databaseName);
      const existing = await database.listCollections({}, { nameOnly: true }).toArray();
      const existingNames = new Set(existing.map((entry) => entry.name));
      const collisions = EXPECTED_EMPTY_COLLECTIONS.filter((name) => existingNames.has(name));
      if (collisions.length) {
        throw new Error(
          `Disposable integration database already contains collections: ${collisions.join(", ")}. Refusing to run.`
        );
      }

      const authConfig = {
        authUrl: FRONTEND_ORIGIN,
        frontendOrigin: FRONTEND_ORIGIN,
        isProduction: false,
      };
      emailAdapter = createMockEmailVerificationAdapter();
      invitationRepository = createInvitationRepository({
        invitations: database.collection("user_invitations"),
        operations: database.collection("invitation_operations"),
        rateLimits: database.collection("invitation_rate_limits"),
      });
      const signupGate = createSignupGateHooks({
        resolveReservation: async (context) => {
          try {
            return await invitationRepository.findByRedemptionId(context.redemptionId);
          } catch {
            return null;
          }
        },
      });
      const adminPluginOptions = getBetterAuthAdminOptions();
      gatedAuth = betterAuth(
        createAuthOptions(
          authConfig,
          mongodbAdapter(database, { client }),
          { adminPlugin: admin, adminPluginOptions, signupGate, emailVerificationAdapter: emailAdapter }
        )
      );
      // Ungated instance exists only to seed the Super Admin creator through
      // Better Auth's own server API before the gated instance is exercised.
      const seedAuth = betterAuth(
        createAuthOptions(
          authConfig,
          mongodbAdapter(database, { client }),
          { adminPlugin: admin, adminPluginOptions, emailVerificationAdapter: emailAdapter }
        )
      );

      const headers = () => createTrustedAuthHeaders(FRONTEND_ORIGIN);
      const created = await seedAuth.api.createUser({
        body: {
          email: CREATOR_EMAIL,
          password: CREATOR_PASSWORD,
          name: "Test Super Admin",
          role: "super_admin",
        },
      });
      creatorId = created.user.id;
      await seedAuth.api.sendVerificationEmail({ body: { email: CREATOR_EMAIL }, headers: headers() });
      const creatorSend = [...emailAdapter.sends].reverse().find((s) => s.email === CREATOR_EMAIL);
      assert.ok(creatorSend?.token, "creator verification email was not captured");
      await seedAuth.api.verifyEmail({ query: { token: creatorSend.token }, headers: headers() });

      userRepository = createUserRepository({ users: database.collection("user") });
      const creator = await userRepository.findById(creatorId);
      assert.equal(creator?.role, "super_admin");
      assert.equal(creator?.emailVerified, true);

      const audit = createInvitationAuditRepository({
        collection: database.collection("audit_events"),
      });
      invitationService = createInvitationService({
        repository: invitationRepository,
        audit,
        trustedOrigin: FRONTEND_ORIGIN,
        expirationHours: 48,
      });

      faults = { signUp: "ok", send: false };
      signUpResults = [];
      const faultedAuthApi = {
        async signUpEmail(args) {
          if (faults.signUp === "throw-before") throw new Error("injected failure before BA write");
          const result = await gatedAuth.api.signUpEmail(args);
          signUpResults.push(result);
          if (faults.signUp === "throw-after") throw new Error("injected failure after BA write");
          return result;
        },
        async sendVerificationEmail(args) {
          if (faults.send) throw new Error("injected provider failure");
          return gatedAuth.api.sendVerificationEmail(args);
        },
      };
      redemptionService = createRedemptionService({
        invitationService,
        repository: invitationRepository,
        userRepository,
        authApi: faultedAuthApi,
        emailVerificationAdapter: emailAdapter,
        trustedOrigin: FRONTEND_ORIGIN,
      });
      recoveryService = createRecoveryService({
        invitationService,
        repository: invitationRepository,
        userRepository,
        authApi: faultedAuthApi,
        emailVerificationAdapter: emailAdapter,
        trustedOrigin: FRONTEND_ORIGIN,
      });
    });

    after(async () => {
      faults = null;
      if (client) await client.close();
    });

    it("redeems a valid invitation end-to-end with a real Better Auth account", async () => {
      const email = "redeem-ok@example.test";
      const { invitation, token } = await invite(email, "admin");
      const result = await redemptionService.redeem(redeemInput(token));
      assert.equal(result.status, "verification_pending");

      const stored = await invitationRepository.findById(invitation.id);
      assert.equal(stored.status, "consumed");
      assert.equal(stored.tokenHash, hashInvitationToken(token));
      assert.equal(JSON.stringify(stored).includes(token), false);
      assert.ok(stored.createdUserId);

      const user = await userRepository.findById(stored.createdUserId);
      assert.equal(user.email, email);
      assert.equal(user.role, "admin");
      assert.equal(user.emailVerified, false);
      assert.equal(user.banned, false);

      const signUp = signUpResults.at(-1);
      assert.equal(signUp.token, null);

      const accounts = (await database.collection("account").find({}).toArray()).filter(
        (doc) => String(doc.userId) === String(user.id)
      );
      const credential = accounts.find((a) => a.providerId === "credential");
      assert.ok(credential?.password, "credential account was not created");
      assert.notEqual(credential.password, PASSWORD);
      assert.equal(credential.password.includes(PASSWORD), false);

      const auditEvent = await database.collection("audit_events").findOne({
        action: "INVITATION_CONSUMED",
        targetId: invitation.id,
      });
      assert.ok(auditEvent, "consumed audit event missing");
      assert.equal(JSON.stringify(auditEvent).includes(token), false);
      assert.equal(JSON.stringify(auditEvent).includes(PASSWORD), false);
    });

    it("rejects direct gated signUpEmail calls without a reservation context", async () => {
      const email = "direct-attacker@example.test";
      await assert.rejects(
        gatedAuth.api.signUpEmail({
          body: { email, name: "Attacker", password: PASSWORD },
          headers: createTrustedAuthHeaders(FRONTEND_ORIGIN),
        })
      );
      assert.equal((await usersByEmail(email)).length, 0);
    });

    it("rejects direct HTTP sign-up and admin create-user through the real BA handler", async () => {
      const signUpResponse = await gatedAuth.handler(
        new Request(`${FRONTEND_ORIGIN}/api/auth/sign-up/email`, {
          method: "POST",
          headers: { origin: FRONTEND_ORIGIN, "content-type": "application/json" },
          body: JSON.stringify({ email: "http-attacker@example.test", name: "A", password: PASSWORD }),
        })
      );
      assert.equal(signUpResponse.status, 403);
      assert.equal((await usersByEmail("http-attacker@example.test")).length, 0);

      const adminResponse = await gatedAuth.handler(
        new Request(`${FRONTEND_ORIGIN}/api/auth/admin/create-user`, {
          method: "POST",
          headers: { origin: FRONTEND_ORIGIN, "content-type": "application/json" },
          body: JSON.stringify({ email: "http-admin@example.test", name: "A", password: PASSWORD, role: "super_admin" }),
        })
      );
      assert.equal(adminResponse.status, 401);
      assert.equal((await usersByEmail("http-admin@example.test")).length, 0);

      const gatedCreate = "gated-admin-create@example.test";
      await assert.rejects(
        gatedAuth.api.createUser({
          body: { email: gatedCreate, name: "A", password: PASSWORD, role: "user" },
        })
      );
      assert.equal((await usersByEmail(gatedCreate)).length, 0);
    });

    it("allows exactly one concurrent redemption and rejects replay", async () => {
      const email = "race@example.test";
      const { invitation, token } = await invite(email);
      const firstKey = nextKey("redeem");
      const results = await Promise.allSettled([
        redemptionService.redeem(redeemInput(token, { idempotencyKey: firstKey })),
        redemptionService.redeem(redeemInput(token)),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(results.filter((r) => r.status === "rejected").length, 1);
      assert.equal((await usersByEmail(email)).length, 1);
      assert.equal((await invitationRepository.findById(invitation.id)).status, "consumed");

      await assert.rejects(redemptionService.redeem(redeemInput(token)), {
        code: "INVITATION_ALREADY_USED",
      });
      const replay = await redemptionService.redeem(
        redeemInput(token, { idempotencyKey: firstKey })
      );
      assert.equal(replay.idempotentReplay, true);
      assert.equal((await usersByEmail(email)).length, 1);
    });

    it("resolves resend-vs-redeem and revoke-vs-redeem races with at most one account", async () => {
      const resendEmail = "race-resend@example.test";
      const resendInvite = await invite(resendEmail);
      const resendResults = await Promise.allSettled([
        redemptionService.redeem(redeemInput(resendInvite.token)),
        invitationService.resend({
          id: resendInvite.invitation.id,
          actorId: creatorId,
          requestId: nextKey("resend-request"),
          idempotencyKey: nextKey("resend"),
        }),
      ]);
      assert.equal(resendResults.filter((r) => r.status === "fulfilled").length, 1);
      const afterResend = await invitationRepository.findById(resendInvite.invitation.id);
      if (resendResults[0].status === "fulfilled") {
        assert.equal(afterResend.status, "consumed");
        assert.equal((await usersByEmail(resendEmail)).length, 1);
      } else {
        assert.equal(afterResend.status, "pending");
        assert.equal((await usersByEmail(resendEmail)).length, 0);
      }

      const revokeEmail = "race-revoke@example.test";
      const revokeInvite = await invite(revokeEmail);
      const revokeResults = await Promise.allSettled([
        redemptionService.redeem(redeemInput(revokeInvite.token)),
        invitationService.revoke({
          id: revokeInvite.invitation.id,
          actorId: creatorId,
          requestId: nextKey("revoke-request"),
          idempotencyKey: nextKey("revoke"),
        }),
      ]);
      assert.equal(revokeResults.filter((r) => r.status === "fulfilled").length, 1);
      const afterRevoke = await invitationRepository.findById(revokeInvite.invitation.id);
      if (revokeResults[0].status === "fulfilled") {
        assert.equal(afterRevoke.status, "consumed");
        assert.equal((await usersByEmail(revokeEmail)).length, 1);
      } else {
        assert.equal(afterRevoke.status, "revoked");
        assert.equal((await usersByEmail(revokeEmail)).length, 0);
      }
    });

    it("rejects duplicate emails and invalid passwords without consuming the invitation", async () => {
      const email = "duplicate-live@example.test";
      const { invitation, token } = await invite(email);
      await database.collection("user").insertOne({
        _id: `preexisting-${nextKey("user")}`,
        email,
        name: "Pre-existing",
        emailVerified: true,
        role: "user",
        banned: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await assert.rejects(redemptionService.redeem(redeemInput(token)), {
        code: "EMAIL_ALREADY_REGISTERED",
      });
      assert.equal((await invitationRepository.findById(invitation.id)).status, "pending");
      assert.equal((await usersByEmail(email)).length, 1);

      const weak = await invite("weak-live@example.test");
      await assert.rejects(
        redemptionService.redeem(redeemInput(weak.token, { password: "short" })),
        { code: "INVALID_PASSWORD" }
      );
      assert.equal((await invitationRepository.findById(weak.invitation.id)).status, "pending");
      assert.equal((await usersByEmail("weak-live@example.test")).length, 0);
    });

    it("recovers from a failure before user creation by revoking after reconciliation", async () => {
      const email = "fail-before@example.test";
      const { invitation, token } = await invite(email);
      faults.signUp = "throw-before";
      try {
        await assert.rejects(redemptionService.redeem(redeemInput(token)), {
          code: "RECOVERY_REQUIRED",
        });
      } finally {
        faults.signUp = "ok";
      }
      assert.equal((await invitationRepository.findById(invitation.id)).status, "recovery_required");
      assert.equal((await usersByEmail(email)).length, 0);
      const recovered = await recoveryService.reconcile({
        id: invitation.id,
        actorId: creatorId,
        requestId: nextKey("recover-request"),
      });
      assert.equal(recovered.status, "revoked");
      assert.equal((await invitationRepository.findById(invitation.id)).status, "revoked");
    });

    it("completes redemption when signup fails after the BA user was written", async () => {
      const email = "fail-after@example.test";
      const { invitation, token } = await invite(email, "admin");
      faults.signUp = "throw-after";
      try {
        const result = await redemptionService.redeem(redeemInput(token));
        assert.equal(result.status, "verification_pending");
      } finally {
        faults.signUp = "ok";
      }
      const stored = await invitationRepository.findById(invitation.id);
      assert.equal(stored.status, "consumed");
      const users = await usersByEmail(email);
      assert.equal(users.length, 1);
      assert.equal(String(users[0]._id), stored.createdUserId);
    });

    it("holds recovery_required on verification-dispatch failure, blocks sign-in, then reconciles once", async () => {
      const email = "verify-fail@example.test";
      const { invitation, token } = await invite(email, "user");
      const key = nextKey("redeem");
      faults.send = true;
      try {
        await assert.rejects(
          redemptionService.redeem(redeemInput(token, { idempotencyKey: key })),
          { code: "RECOVERY_REQUIRED" }
        );
      } finally {
        faults.send = false;
      }
      const stored = await invitationRepository.findById(invitation.id);
      assert.equal(stored.status, "recovery_required");
      assert.ok(stored.createdUserId);
      const user = await userRepository.findByEmail(email);
      assert.equal(user.emailVerified, false);
      assert.equal((await sessionsFor(user.id)).length, 0);
      await assert.rejects(
        gatedAuth.api.signInEmail({
          body: { email, password: PASSWORD },
          headers: createTrustedAuthHeaders(FRONTEND_ORIGIN),
        }),
        (error) => error.body?.code === "EMAIL_NOT_VERIFIED" || error.statusCode === 403
      );
      await assert.rejects(redemptionService.redeem(redeemInput(token, { idempotencyKey: key })), {
        code: "RECOVERY_REQUIRED",
      });
      assert.equal((await usersByEmail(email)).length, 1);

      const outcomes = await Promise.allSettled([
        recoveryService.reconcile({ id: invitation.id, actorId: creatorId, requestId: nextKey("recover-request") }),
        recoveryService.reconcile({ id: invitation.id, actorId: creatorId, requestId: nextKey("recover-request") }),
      ]);
      assert.equal(outcomes.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(outcomes.filter((r) => r.status === "rejected").length, 1);
      assert.equal((await invitationRepository.findById(invitation.id)).status, "consumed");
      assert.equal((await usersByEmail(email)).length, 1);
    });

    it("verifies email, requires explicit sign-in, and rejects banned users", async () => {
      const email = "verify-e2e@example.test";
      const { token } = await invite(email, "admin");
      await redemptionService.redeem(redeemInput(token));
      const headers = createTrustedAuthHeaders(FRONTEND_ORIGIN);
      const send = [...emailAdapter.sends].reverse().find((s) => s.email === email);
      assert.ok(send?.token, "verification email was not captured");
      const beforeVerify = await userRepository.findByEmail(email);
      assert.equal(beforeVerify.emailVerified, false);
      assert.equal((await sessionsFor(beforeVerify.id)).length, 0);

      await gatedAuth.api.verifyEmail({ query: { token: send.token }, headers });
      const verified = await userRepository.findByEmail(email);
      assert.equal(verified.emailVerified, true);
      assert.equal((await sessionsFor(verified.id)).length, 0);

      const signIn = await gatedAuth.api.signInEmail({
        body: { email, password: PASSWORD },
        headers,
        returnHeaders: true,
      });
      assert.ok(signIn.response?.token, "sign-in returned no session token");
      assert.equal((await sessionsFor(verified.id)).length >= 1, true);
      const cookiePair = signIn.headers.getSetCookie()[0].split(";")[0];
      const session = await gatedAuth.api.getSession({
        headers: new Headers({ cookie: cookiePair }),
      });
      assert.equal(session?.user?.id, verified.id);

      const idCandidates = [verified.id];
      if (/^[a-f\d]{24}$/i.test(verified.id)) idCandidates.push(new ObjectId(verified.id));
      await database
        .collection("user")
        .updateOne({ _id: { $in: idCandidates } }, { $set: { banned: true } });

      await assert.rejects(
        gatedAuth.api.signInEmail({ body: { email, password: PASSWORD }, headers })
      );

      const middleware = requireAuthenticated({
        getSession: (request) =>
          gatedAuth.api.getSession({ headers: fromNodeHeaders(request.headers) }),
      });
      let nextCalled = false;
      const response = {
        statusCode: null,
        body: null,
        status(value) { this.statusCode = value; return this; },
        json(value) { this.body = value; return this; },
      };
      await middleware(
        { headers: { cookie: cookiePair }, requestId: "banned-check" },
        response,
        (error) => {
          if (error) throw error;
          nextCalled = true;
        }
      );
      assert.equal(nextCalled, false);
      assert.equal(response.statusCode, 403);
    });

    it("expires leases into recovery_required and reconciles a no-account claim", async () => {
      const leaseService = createInvitationService({
        repository: invitationRepository,
        audit: createInvitationAuditRepository({ collection: database.collection("audit_events") }),
        trustedOrigin: FRONTEND_ORIGIN,
        expirationHours: 48,
        redemptionLeaseMs: 1000,
      });
      const email = "lease@example.test";
      const { invitation, token } = await invite(email, "user", leaseService);
      await leaseService.claimForRedemption({ token, requestId: nextKey("lease-claim") });
      await sleep(1200);
      const validation = await leaseService.validate({ token, requestId: nextKey("lease-validate") });
      assert.equal(validation.status, "recovery_required");
      assert.equal((await invitationRepository.findById(invitation.id)).status, "recovery_required");

      const leaseRecovery = createRecoveryService({
        invitationService: leaseService,
        repository: invitationRepository,
        userRepository,
        authApi: {
          sendVerificationEmail: (args) => gatedAuth.api.sendVerificationEmail(args),
        },
        emailVerificationAdapter: emailAdapter,
        trustedOrigin: FRONTEND_ORIGIN,
        redemptionLeaseMs: 1000,
      });
      const recovered = await leaseRecovery.reconcile({
        id: invitation.id,
        actorId: creatorId,
        requestId: nextKey("lease-recover"),
      });
      assert.equal(recovered.status, "revoked");
      assert.equal((await usersByEmail(email)).length, 0);
    });

    it("reports (does not hide) an audit gap when consumption audit persistence fails", async () => {
      const logs = [];
      const failingAuditService = createInvitationService({
        repository: invitationRepository,
        audit: {
          record: async (event) => {
            if (event.action === "INVITATION_CONSUMED") {
              throw new Error("injected audit failure");
            }
            return createInvitationAuditRepository({
              collection: database.collection("audit_events"),
            }).record(event);
          },
        },
        trustedOrigin: FRONTEND_ORIGIN,
        expirationHours: 48,
        logger: { error: (entry) => logs.push(entry) },
      });
      const failingLogger = { error: (entry) => logs.push(entry) };
      const failingRedemption = createRedemptionService({
        invitationService: failingAuditService,
        repository: invitationRepository,
        userRepository,
        authApi: {
          signUpEmail: (args) => gatedAuth.api.signUpEmail(args),
          sendVerificationEmail: (args) => gatedAuth.api.sendVerificationEmail(args),
        },
        emailVerificationAdapter: emailAdapter,
        trustedOrigin: FRONTEND_ORIGIN,
        logger: failingLogger,
      });
      const email = "audit-gap@example.test";
      const { token } = await invite(email, "user", failingAuditService);
      const result = await failingRedemption.redeem(redeemInput(token));
      assert.equal(result.status, "verification_pending");
      const stored = await invitationRepository.findByTokenHash(hashInvitationToken(token));
      assert.equal(stored.status, "consumed");
      const auditEvent = await database.collection("audit_events").findOne({
        action: "INVITATION_CONSUMED",
        targetId: stored._id.toString(),
      });
      assert.equal(auditEvent, null);
      assert.equal(
        logs.some((entry) => entry?.event === "redemption_consumed_audit_failed"),
        true
      );
    });

    it("enforces DB-backed rate limiting with real indexes", async () => {
      const limiter = createInvitationRateLimiter({
        collection: database.collection("invitation_rate_limits"),
        namespace: "integration-redemption",
        limit: 2,
        keyForRequest: () => "198.51.100.7",
      });
      const run = async () => {
        let nextError = "not-called";
        const response = {
          statusCode: 200,
          headers: {},
          setHeader(name, value) { this.headers[name] = value; },
          status(value) { this.statusCode = value; return this; },
          json() { return this; },
        };
        await limiter({ requestId: "rate-live", ip: "198.51.100.7" }, response, (error) => {
          nextError = error ?? null;
        });
        return { response, nextError };
      };
      assert.equal((await run()).nextError, null);
      assert.equal((await run()).nextError, null);
      const third = await run();
      assert.equal(third.response.statusCode, 429);
    });

    it("has the required unique indexes actually present (M-7)", async () => {
      await waitForUniqueIndex(database, "user", "email");
      const invitationIndexes = await database
        .collection("user_invitations")
        .listIndexes()
        .toArray();
      const byKey = (field) =>
        invitationIndexes.find((index) => index.key?.[field] === 1 && index.unique === true);
      assert.ok(byKey("tokenHash"), "tokenHash unique index missing");
      assert.ok(byKey("emailNormalized"), "active-email partial unique index missing");
      assert.ok(byKey("redemptionId"), "redemptionId unique index missing");
      const rateIndexes = await database
        .collection("invitation_rate_limits")
        .listIndexes()
        .toArray();
      assert.equal(
        rateIndexes.some((index) => index.key?.expiresAt === 1 && index.expireAfterSeconds === 0),
        true
      );
    });
  }
);
