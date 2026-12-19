import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSignupGateHooks } from "../../auth/signup-gate.js";

const signupPath = { path: "/sign-up/email" };

function validBody(overrides = {}) {
  return {
    name: "Public User",
    email: "public@example.test",
    password: "password-1234",
    ...overrides,
  };
}

describe("public signup gate", () => {
  it("allows a valid public signup request on the signup endpoint", async () => {
    const gate = createSignupGateHooks();
    await gate.beforeHook({ path: "/sign-up/email", body: validBody() });
  });

  it("allows other Better Auth paths without touching signup rules", async () => {
    const gate = createSignupGateHooks();
    await gate.beforeHook({
      path: "/sign-in/email",
      body: { email: "public@example.test", password: "password-1234" },
    });
  });

  it("forces the default user role and safe defaults on signup only", async () => {
    const gate = createSignupGateHooks();
    const created = await gate.databaseHooks.user.create.before(
      {
        email: "Public@Example.Test",
        name: "  Public User  ",
        role: "super_admin",
        banned: true,
        emailVerified: true,
      },
      signupPath
    );
    assert.equal(created.data.role, "user");
    assert.equal(created.data.name, "Public User");
    assert.equal(created.data.banned, false);
    assert.equal(created.data.banReason, null);
    assert.equal(created.data.banExpires, null);
    assert.equal(created.data.emailVerified, false);

    // Every other creation path remains blocked (Admin createUser, internal
    // callers, missing endpoint context, invalid email).
    for (const [user, context] of [
      [{ email: "other@example.test", name: "Other" }, undefined],
      [{ email: "other@example.test", name: "Other" }, null],
      [{ email: "other@example.test", name: "Other" }, { path: "/admin/create-user" }],
      [{ email: "other@example.test", name: "Other" }, { path: "/some-other-endpoint" }],
      [{ name: "No Email" }, signupPath],
    ]) {
      assert.equal(
        await gate.databaseHooks.user.create.before(user, context),
        false
      );
    }
  });

  it("rejects privileged signup fields on the public path", async () => {
    const gate = createSignupGateHooks();
    for (const field of [
      { role: "admin" },
      { role: "super_admin" },
      { role: "user" },
      { banned: false },
      { emailVerified: true },
      { banExpires: null },
      { banReason: "x" },
    ]) {
      await assert.rejects(
        gate.beforeHook({ path: "/sign-up/email", body: validBody(field) }),
        (error) =>
          error.body?.code === "ROLE_NOT_ALLOWED" && error.statusCode === 400
      );
    }
  });

  it("validates name, email and password server-side", async () => {
    const gate = createSignupGateHooks();
    const cases = [
      [{ name: "   " }, "INVALID_NAME"],
      [{ name: "x".repeat(101) }, "INVALID_NAME"],
      [{ email: "not-an-email" }, "INVALID_EMAIL"],
      [{ email: "a@b" }, "INVALID_EMAIL"],
      [{ password: "short" }, "INVALID_PASSWORD"],
      [{ password: "x".repeat(129) }, "INVALID_PASSWORD"],
    ];
    for (const [override, code] of cases) {
      await assert.rejects(
        gate.beforeHook({ path: "/sign-up/email", body: validBody(override) }),
        (error) => error.body?.code === code && error.statusCode === 400
      );
    }
  });

  it("blocks session creation for unverified or banned users", async () => {
    const gate = createSignupGateHooks();
    const before = gate.databaseHooks.session.create.before;
    const contextFor = (user) => ({
      context: {
        internalAdapter: {
          findUserById: async () => user,
        },
      },
    });
    assert.equal(
      await before({ userId: "1" }, contextFor({ emailVerified: false })),
      false
    );
    assert.equal(
      await before(
        { userId: "1" },
        contextFor({ emailVerified: true, banned: true })
      ),
      false
    );
    assert.equal(
      await before({ userId: "1" }, contextFor({ emailVerified: true })),
      undefined
    );
    assert.equal(await before({ userId: "1" }, null), false);

    // Without a configured email provider, unverified accounts may hold
    // sessions, but banned accounts are still rejected.
    const noVerificationGate = createSignupGateHooks({
      requireVerifiedEmail: false,
    });
    const beforeNoVerification = noVerificationGate.databaseHooks.session.create.before;
    assert.equal(
      await beforeNoVerification({ userId: "1" }, contextFor({ emailVerified: false })),
      undefined
    );
    assert.equal(
      await beforeNoVerification(
        { userId: "1" },
        contextFor({ emailVerified: false, banned: true })
      ),
      false
    );
  });
});
