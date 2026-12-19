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
  role: "operator",
  leaseExpiresAt: new Date(Date.now() + 60_000),
};

function reservation(overrides = {}) {
  return {
    status: "redeeming",
    redemptionId: "redemption-1",
    emailNormalized: "invited@example.test",
    assignedRole: "operator",
    expiresAt: new Date(Date.now() + 60_000),
    redemptionLeaseExpiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  };
}

describe("invitation signup gate", () => {
  it("rejects direct sign-up calls without a reservation context", async () => {
    const gate = createSignupGateHooks({
      resolveReservation: async () => reservation(),
    });
    await assert.rejects(
      gate.beforeHook({
        path: "/sign-up/email",
        body: {
          email: "invited@example.test",
          name: "Invited",
          password: "password-1234",
        },
      }),
      (error) => error.body?.code === "INVITATION_REQUIRED" && error.statusCode === 403
    );
    assert.equal(
      await gate.databaseHooks.user.create.before({
        email: "invited@example.test",
        name: "Invited",
      }),
      false
    );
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
    assert.equal(result.data.role, "operator");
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
        (error) => error.body?.code === "INVITATION_REQUIRED"
      );
    });
    assert.equal(getSignupContext(), null);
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
  });
});
