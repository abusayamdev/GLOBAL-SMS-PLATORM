import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { before, describe, it } from "node:test";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { admin } from "better-auth/plugins";
import { createAuthOptions } from "../../auth/config.js";
import { getBetterAuthAdminOptions } from "../../auth/role-permissions.js";
import { createSignupGateHooks } from "../../auth/signup-gate.js";
import { createTrustedAuthHeaders } from "../../invitations/redemption-service.js";

const FRONTEND_ORIGIN = "http://localhost:3000";
const PASSWORD = "RegistrationPass123!";

// Real Better Auth 1.7.31 dispatch against its in-memory adapter. This
// verifies hook ordering, role forcing, validation, credential hashing and
// session behavior without MongoDB; live Mongo persistence is verified
// separately.
if (!process.env.BETTER_AUTH_SECRET) {
  process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("base64url");
}

function createRegistrationAuth() {
  const db = { user: [], session: [], account: [], verification: [], rateLimit: [] };
  const signupGate = createSignupGateHooks({
    resolveReservation: async () => null,
    // No email provider configured for these tests.
    requireVerifiedEmail: false,
  });
  const options = createAuthOptions(
    { authUrl: FRONTEND_ORIGIN, frontendOrigin: FRONTEND_ORIGIN, isProduction: false },
    memoryAdapter(db),
    {
      adminPlugin: admin,
      adminPluginOptions: getBetterAuthAdminOptions(),
      signupGate,
      emailVerificationAdapter: undefined,
    }
  );
  options.rateLimit = { ...options.rateLimit, enabled: false };
  return { auth: betterAuth(options), db };
}

function headers() {
  return createTrustedAuthHeaders(FRONTEND_ORIGIN);
}

function userKey(user) {
  return user.id ?? (user._id ? String(user._id) : undefined);
}

describe("public registration (real Better Auth dispatch, in-memory adapter)", () => {
  let auth;
  let db;

  before(() => {
    ({ auth, db } = createRegistrationAuth());
  });

  it("registers a public user without an invitation and assigns role user", async () => {
    const email = "Public.New@Example.test";
    const result = await auth.api.signUpEmail({
      body: { name: "Public New", email, password: PASSWORD },
      headers: headers(),
    });
    assert.equal(result.user.email, "public.new@example.test");
    assert.equal(result.user.name, "Public New");
    assert.ok(result.user.id);

    const stored = db.user.find((u) => u.email === "public.new@example.test");
    assert.ok(stored, "user document was not persisted");
    assert.equal(stored.role, "user");
    assert.equal(stored.emailVerified, false);
    assert.equal(stored.banned, false);
    assert.equal(Object.hasOwn(stored, "password"), false);

    const accounts = db.account.filter((a) => String(a.userId) === String(userKey(stored)));
    assert.equal(accounts.length, 1);
    assert.equal(accounts[0].providerId, "credential");
    const hash = accounts[0].password;
    assert.equal(typeof hash, "string");
    assert.notEqual(hash, PASSWORD);
    assert.equal(hash.includes(PASSWORD), false);
  });

  it("rejects attempted admin/super_admin roles and privileged fields", async () => {
    for (const attempt of [
      { role: "admin" },
      { role: "super_admin" },
      { role: "user" },
      { emailVerified: true },
      { banned: true },
    ]) {
      const email = `tamper-${Math.random().toString(36).slice(2)}@example.test`;
      await assert.rejects(
        auth.api.signUpEmail({
          body: { name: "Tamper", email, password: PASSWORD, ...attempt },
          headers: headers(),
        }),
        (error) => error.body?.code === "ROLE_NOT_ALLOWED" && error.statusCode === 400
      );
      assert.equal(db.user.some((u) => u.email === email), false);
    }
    assert.equal(db.user.filter((u) => u.role !== "user").length, 0);
  });
});

describe("public registration input validation and login", () => {
  let auth;
  let db;

  before(() => {
    ({ auth, db } = createRegistrationAuth());
  });

  it("rejects invalid email addresses", async () => {
    let rejected = false;
    try {
      await auth.api.signUpEmail({
        body: { name: "Bad Email", email: "not-an-email", password: PASSWORD },
        headers: headers(),
      });
    } catch {
      rejected = true;
    }
    assert.equal(rejected, true);
    assert.equal(db.user.length, 0);
  });

  it("rejects weak or over-long passwords", async () => {
    for (const password of ["short", "x".repeat(129)]) {
      let rejected = false;
      try {
        await auth.api.signUpEmail({
          body: { name: "Weak", email: "weak@example.test", password },
          headers: headers(),
        });
      } catch {
        rejected = true;
      }
      assert.equal(rejected, true);
    }
    assert.equal(db.user.length, 0);
  });

  it("rejects missing required fields", async () => {
    const valid = { name: "Missing", email: "missing@example.test", password: PASSWORD };
    for (const field of ["name", "email", "password"]) {
      const body = { ...valid };
      delete body[field];
      await assert.rejects(
        auth.api.signUpEmail({ body, headers: headers() })
      );
    }
    await assert.rejects(
      auth.api.signUpEmail({
        body: { ...valid, name: "   " },
        headers: headers(),
      }),
      (error) => error.body?.code === "INVALID_NAME" && error.statusCode === 400
    );
    assert.equal(db.user.length, 0);
  });

  it("handles duplicate emails safely, including case variants", async () => {
    const email = "duplicate@example.test";
    await auth.api.signUpEmail({
      body: { name: "First", email, password: PASSWORD },
      headers: headers(),
    });
    assert.equal(db.user.length, 1);

    for (const duplicate of [email, "DUPLICATE@Example.test"]) {
      let rejected = false;
      try {
        await auth.api.signUpEmail({
          body: { name: "Second", email: duplicate, password: PASSWORD },
          headers: headers(),
        });
      } catch {
        rejected = true;
      }
      assert.equal(rejected, true);
    }
    assert.equal(db.user.length, 1);
    assert.equal(db.user[0].name, "First");
  });

  it("logs in, persists a database-backed session, and invalidates it on sign out", async () => {
    const email = "session@example.test";
    const reg = await auth.api.signUpEmail({
      body: { name: "Session User", email, password: PASSWORD },
      headers: headers(),
    });
    const user = db.user.find((u) => u.email === email);
    assert.ok(user);
    assert.equal(reg.user.id, userKey(user));

    const signIn = await auth.api.signInEmail({
      body: { email, password: PASSWORD },
      headers: headers(),
      returnHeaders: true,
    });
    assert.ok(signIn.response?.token);
    const setCookie = signIn.headers.getSetCookie();
    assert.ok(setCookie.length > 0 && setCookie[0].includes("HttpOnly"));
    const cookieHeader = new Headers({ cookie: setCookie[0].split(";")[0] });

    const session = await auth.api.getSession({ headers: cookieHeader });
    assert.equal(session?.user?.email, email);
    assert.equal(session?.user?.emailVerified, false);

    const sessionsBefore = db.session.filter(
      (s) => String(s.userId) === String(userKey(user))
    );
    assert.equal(sessionsBefore.length >= 1, true);

    await auth.api.signOut({ headers: cookieHeader });
    const afterSignOut = await auth.api.getSession({ headers: cookieHeader });
    assert.equal(afterSignOut, null);
  });

  it("rejects invalid credentials without creating a session", async () => {
    const email = "wrongpass@example.test";
    await auth.api.signUpEmail({
      body: { name: "Wrong Pass", email, password: PASSWORD },
      headers: headers(),
    });
    const sessionCountBefore = db.session.length;
    let rejected = false;
    try {
      await auth.api.signInEmail({
        body: { email, password: "DefinitelyWrong123!" },
        headers: headers(),
      });
    } catch {
      rejected = true;
    }
    assert.equal(rejected, true);
    assert.equal(db.session.length, sessionCountBefore);
  });

  it("keeps Admin plugin server createUser blocked without a session", async () => {
    await assert.rejects(
      auth.api.createUser({
        body: { name: "Sneaky", email: "sneaky@example.test", password: PASSWORD, role: "super_admin" },
      })
    );
    assert.equal(db.user.some((u) => u.email === "sneaky@example.test"), false);
  });
});
