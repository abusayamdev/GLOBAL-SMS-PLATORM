import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSignupGateHooks,
  getSignupContext,
  runWithSignupContext,
} from "../../auth/signup-gate.js";

const context = {
  invitationId: "invitation-1",
  redemptionId: "redemption-1",
  emailNormalized: "invited@example.test",
  role: "admin",
  leaseExpiresAt: new Date(Date.now() + 60_000),
};

function reservation(overrides = {}) {
  return {
    status: "redeeming",
    redemptionId: "redemption-1",
    emailNormalized: "invited@example.test",
    assignedRole: "admin",
    expiresAt: new Date(Date.now() + 60_000),
    redemptionLeaseExpiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  };
}

describe("invitation signup gate", () => {
  it("allows public sign-up without a reservation context and forces the user role", async () => {
    const gate = createSignupGateHooks({
      resolveReservation: async () => reservation(),
    });
    await gate.beforeHook({
      path: "/sign-up/email",
      body: {
        email: "public@example.test",
        name: "Public User",
        password: "password-1234",
      },
    });
    const endpointContext = { path: "/sign-up/email" };
    const created = await gate.databaseHooks.user.create.before(
      {
        email: "Public@Example.Test",
        name: "Public User",
        role: "super_admin",
        banned: true,
        emailVerified: true,
      },
      endpointContext
    );
    assert.equal(created.data.role, "user");
    assert.equal(created.data.banned, false);
    assert.equal(created.data.banReason, null);
    assert.equal(created.data.banExpires, null);
    assert.equal(created.data.emailVerified, false);

    // Creation paths other than public sign-up remain blocked without a
    // reservation context (Admin createUser, internal callers, no context).
    for (const context of [
      undefined,
      null,
      { path: "/admin/create-user" },
      { path: "/some-other-endpoint" },
    ]) {
      assert.equal(
        await gate.databaseHooks.user.create.before(
          { email: "other@example.test", name: "Other" },
          context
        ),
        false
      );
    }
  });

  it("allows other Better Auth paths without a reservation context", async () => {
    const gate = createSignupGateHooks({
      resolveReservation: async () => null,
    });
    await gate.beforeHook({
      path: "/sign-in/email",
      body: { email: "invited@example.test", password: "password-1234" },
    });
  });

  it("assigns the invitation role and safe defaults inside a reservation", async () => {
    const gate = createSignupGateHooks({
      resolveReservation: async () => reservation(),
    });
    const result = await runWithSignupContext(context, () =>
      gate.databaseHooks.user.create.before({
        email: "Invited@Example.Test",
        name: "Invited",
        role: "super_admin",
        banned: true,
        emailVerified: true,
      })
    );
    assert.equal(result.data.role, "admin");
    assert.equal(result.data.banned, false);
    assert.equal(result.data.banReason, null);
    assert.equal(result.data.banExpires, null);
    assert.equal(result.data.emailVerified, false);
  });

  it("fails closed for expired, mismatched, or missing reservations", async () => {
    for (const resolveReservation of [
      async () => null,
      async () => reservation({ status: "pending" }),
      async () =>
        reservation({
          redemptionLeaseExpiresAt: new Date(Date.now() - 1000),
        }),
      async () =>
        reservation({ emailNormalized: "other@example.test" }),
      async () => reservation({ assignedRole: "owner" }),
      async () => {
        throw new Error("database unavailable");
      },
    ]) {
      const gate = createSignupGateHooks({ resolveReservation });
      const result = await runWithSignupContext(context, () =>
        gate.databaseHooks.user.create.before({
          email: "invited@example.test",
          name: "Invited",
        })
      );
      assert.equal(result, false);
    }
  });

  it("rejects email mismatch and privileged fields at the endpoint hook", async () => {
    const gate = createSignupGateHooks({
      resolveReservation: async () => reservation(),
    });
    await runWithSignupContext(context, async () => {
      await gate.beforeHook({
        path: "/sign-up/email",
        body: { email: "invited@example.test", name: "Ok", password: "password-1234" },
      });
      await assert.rejects(
        gate.beforeHook({
          path: "/sign-up/email",
          body: {
            email: "attacker@example.test",
            name: "Bad",
            password: "password-1234",
          },
        }),
        (error) => error.body?.code === "INVITATION_REQUIRED"
      );
      await assert.rejects(
        gate.beforeHook({
          path: "/sign-up/email",
          body: {
            email: "invited@example.test",
            name: "Bad",
            password: "password-1234",
            role: "super_admin",
          },
        }),
        (error) => error.body?.code === "ROLE_NOT_ALLOWED" && error.statusCode === 400
      );
    });
    assert.equal(getSignupContext(), null);
  });

  it("rejects privileged signup fields on the public path", async () => {
    const gate = createSignupGateHooks({
      resolveReservation: async () => null,
    });
    for (const field of [
      { role: "admin" },
      { role: "super_admin" },
      { role: "user" },
      { banned: false },
      { emailVerified: true },
      { banExpires: null },
    ]) {
      await assert.rejects(
        gate.beforeHook({
          path: "/sign-up/email",
          body: {
            email: "public@example.test",
            name: "Public",
            password: "password-1234",
            ...field,
          },
        }),
        (error) =>
          error.body?.code === "ROLE_NOT_ALLOWED" && error.statusCode === 400
      );
    }
    await gate.beforeHook({
      path: "/sign-up/email",
      body: { email: "public@example.test", name: "Public", password: "password-1234" },
    });
  });

  it("blocks session creation for unverified or banned users", async () => {
    const gate = createSignupGateHooks({
      resolveReservation: async () => reservation(),
    });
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
      resolveReservation: async () => null,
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
