import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ObjectId } from "mongodb";
import {
  createUserManagementService,
  UserManagementError,
} from "../users/user-management.js";

const SUPER_ADMIN_ID = "650000000000000000000001";
const SECOND_SUPER_ADMIN_ID = "650000000000000000000002";
const ADMIN_ID = "650000000000000000000003";
const USER_ID = "650000000000000000000004";
const BLOCKED_USER_ID = "650000000000000000000005";

function matches(document, filter) {
  if (!filter) return true;
  for (const [key, expected] of Object.entries(filter)) {
    if (key === "$or") {
      if (!expected.some((part) => matches(document, part))) return false;
      continue;
    }
    const actual = document[key];
    if (expected && typeof expected === "object" && "$ne" in expected) {
      if (expected.$ne === true ? actual === true : actual === expected.$ne) return false;
      continue;
    }
    const actualComparable =
      actual && typeof actual.toString === "function" ? actual.toString() : actual;
    const expectedComparable =
      expected && typeof expected.toString === "function"
        ? expected.toString()
        : expected;
    if (actualComparable !== expectedComparable) return false;
  }
  return true;
}

class FakeCollection {
  constructor(documents = []) {
    this.documents = documents.map((document) => ({ ...document }));
    this.inserted = [];
  }

  find(filter = {}) {
    let rows = this.documents.filter((document) => matches(document, filter));
    const query = {
      sort(spec) {
        const [[field, direction]] = Object.entries(spec);
        rows = [...rows].sort((a, b) => {
          const left = new Date(a[field] ?? 0).getTime();
          const right = new Date(b[field] ?? 0).getTime();
          return direction < 0 ? right - left : left - right;
        });
        return query;
      },
      limit(count) {
        rows = rows.slice(0, Math.max(0, Number(count) || 0));
        return query;
      },
      async toArray() {
        return rows;
      },
    };
    return query;
  }

  async findOne(filter) {
    return this.documents.find((document) => matches(document, filter)) ?? null;
  }

  async countDocuments(filter = {}) {
    return this.documents.filter((document) => matches(document, filter)).length;
  }

  async insertOne(document) {
    this.inserted.push(document);
    this.documents.push(document);
    return { insertedId: document._id ?? "inserted-id" };
  }
}

class FakeDatabase {
  constructor(initial = {}) {
    this.collections = new Map(
      Object.entries(initial).map(([name, documents]) => [
        name,
        new FakeCollection(documents),
      ])
    );
    this.auditEvents = new FakeCollection([]);
    this.collections.set("audit_events", this.auditEvents);
  }

  collection(name) {
    if (!this.collections.has(name)) {
      this.collections.set(name, new FakeCollection([]));
    }
    return this.collections.get(name);
  }
}

function makeService(overrides = {}) {
  const now = new Date("2026-12-19T12:00:00.000Z");
  const users = overrides.users ?? [
    {
      _id: new ObjectId(SUPER_ADMIN_ID),
      name: "Super Admin",
      email: "super@example.test",
      role: "super_admin",
      banned: false,
      emailVerified: true,
      createdAt: new Date("2026-12-01T10:00:00.000Z"),
      updatedAt: new Date("2026-12-01T10:00:00.000Z"),
      password: "must-not-leak",
    },
    {
      _id: new ObjectId(ADMIN_ID),
      name: "Admin One",
      email: "admin@example.test",
      role: "admin",
      banned: false,
      emailVerified: true,
      createdAt: new Date("2026-12-02T10:00:00.000Z"),
      updatedAt: new Date("2026-12-02T10:00:00.000Z"),
    },
    {
      _id: new ObjectId(USER_ID),
      name: "User One",
      email: "user@example.test",
      role: "user",
      banned: false,
      emailVerified: false,
      createdAt: new Date("2026-12-03T10:00:00.000Z"),
      updatedAt: new Date("2026-12-03T10:00:00.000Z"),
      lastLoginAt: new Date("2026-12-18T08:00:00.000Z"),
      loginCount: 3,
    },
    {
      _id: new ObjectId(BLOCKED_USER_ID),
      name: "Blocked User",
      email: "blocked@example.test",
      role: "user",
      banned: true,
      banReason: "Abuse",
      banExpires: null,
      emailVerified: false,
      createdAt: new Date("2026-12-04T10:00:00.000Z"),
      updatedAt: new Date("2026-12-04T10:00:00.000Z"),
    },
  ];
  const sessions = overrides.sessions ?? [
    {
      _id: new ObjectId("6500000000000000000000a1"),
      userId: new ObjectId(USER_ID),
      token: "secret-session-token",
      createdAt: new Date("2026-12-18T08:00:00.000Z"),
      expiresAt: new Date("2026-12-20T08:00:00.000Z"),
    },
    {
      _id: new ObjectId("6500000000000000000000a2"),
      userId: new ObjectId(USER_ID),
      token: "expired-session-token",
      createdAt: new Date("2026-12-10T08:00:00.000Z"),
      expiresAt: new Date("2026-12-11T08:00:00.000Z"),
    },
    {
      _id: new ObjectId("6500000000000000000000a3"),
      userId: new ObjectId(ADMIN_ID),
      token: "admin-token",
      createdAt: new Date("2026-12-19T09:00:00.000Z"),
      expiresAt: new Date("2026-12-21T09:00:00.000Z"),
    },
  ];
  const accounts = overrides.accounts ?? [
    {
      _id: new ObjectId("6500000000000000000000b1"),
      userId: new ObjectId(USER_ID),
      providerId: "credential",
      password: "hashed-secret",
    },
    {
      _id: new ObjectId("6500000000000000000000b2"),
      userId: new ObjectId(ADMIN_ID),
      providerId: "credential",
      password: "hashed-secret",
    },
  ];
  const database = new FakeDatabase({ user: users, session: sessions, account: accounts });
  const calls = [];
  let banError = null;
  let unbanError = null;
  let removeError = null;
  const auth = {
    api: {
      async banUser(input) {
        calls.push({ method: "banUser", input });
        if (banError) throw banError;
        return { user: { id: input.body.userId, banned: true } };
      },
      async unbanUser(input) {
        calls.push({ method: "unbanUser", input });
        if (unbanError) throw unbanError;
        return { user: { id: input.body.userId, banned: false } };
      },
      async removeUser(input) {
        calls.push({ method: "removeUser", input });
        if (removeError) throw removeError;
        const usersCollection = database.collection("user");
        usersCollection.documents = usersCollection.documents.filter(
          (document) => String(document._id) !== String(input.body.userId)
        );
        return { success: true };
      },
      async setRole(input) {
        calls.push({ method: "setRole", input });
        const usersCollection = database.collection("user");
        const target = usersCollection.documents.find(
          (document) => String(document._id) === String(input.body.userId)
        );
        if (target) target.role = input.body.role;
        return { user: { id: input.body.userId, role: input.body.role } };
      },
    },
  };
  const service = createUserManagementService({ database, auth, now: () => now });
  return {
    service,
    database,
    calls,
    now,
    setBanError(error) {
      banError = error;
    },
    setRemoveError(error) {
      removeError = error;
    },
  };
}

describe("Phase 2 Super Admin user management service", () => {
  it("lists safe user metadata, login/session info, and summary without password or token leaks", async () => {
    const { service } = makeService();
    const result = await service.listUsers();
    assert.equal(result.summary.total, 4);
    assert.equal(result.summary.active, 3);
    assert.equal(result.summary.blocked, 1);
    assert.equal(result.summary.admins, 1);
    assert.equal(result.summary.superAdmins, 1);
    assert.equal(result.summary.users, 2);
    assert.equal(result.summary.loggedInUsers, 2);
    const user = result.users.find((item) => item.id === USER_ID);
    assert.equal(user.email, "user@example.test");
    assert.equal(user.role, "user");
    assert.equal(user.status, "active");
    assert.equal(user.lastLoginAt, "2026-12-18T08:00:00.000Z");
    assert.equal(user.loginCount, 3);
    assert.equal(user.activeSessionCount, 1);
    assert.equal(user.latestSessionAt, "2026-12-18T08:00:00.000Z");
    assert.equal(user.hasCredentialAccount, true);
    assert.deepEqual(user.providers, ["credential"]);
    assert.equal(JSON.stringify(result).includes("plaintext"), false);
    assert.equal(JSON.stringify(result).includes("must-not-leak"), false);
    assert.equal(JSON.stringify(result).includes("hashed-secret"), false);
    assert.equal(JSON.stringify(result).includes("secret-session-token"), false);
    const blocked = result.users.find((item) => item.id === BLOCKED_USER_ID);
    assert.equal(blocked.status, "blocked");
    assert.equal(blocked.banReason, "Abuse");
    const admin = result.users.find((item) => item.id === ADMIN_ID);
    assert.equal(admin.activeSessionCount, 1);
  });

  it("blocks and unblocks a user through Better Auth and records audit events", async () => {
    const { service, calls, database } = makeService();
    const actor = { id: SUPER_ADMIN_ID, email: "super@example.test", role: "super_admin" };
    const blocked = await service.blockUser({
      actor,
      targetId: USER_ID,
      reason: "Spam activity",
      headers: new Headers({ cookie: "session=test" }),
      requestId: "req-block",
    });
    assert.deepEqual(blocked, {
      success: true,
      changed: true,
      userId: USER_ID,
      status: "blocked",
      auditRecorded: true,
    });
    assert.equal(calls[0].method, "banUser");
    assert.equal(calls[0].input.body.userId, USER_ID);
    assert.equal(calls[0].input.body.banReason, "Spam activity");
    assert.equal(database.auditEvents.inserted[0].action, "USER_BLOCKED");
    assert.equal(database.auditEvents.inserted[0].targetId, USER_ID);
    assert.equal(JSON.stringify(database.auditEvents.inserted[0]).includes("hashed-secret"), false);

    const idempotentBlock = await service.blockUser({
      actor,
      targetId: BLOCKED_USER_ID,
      reason: "Again",
      headers: new Headers(),
    });
    assert.deepEqual(idempotentBlock, {
      success: true,
      changed: false,
      userId: BLOCKED_USER_ID,
      status: "blocked",
      auditRecorded: false,
    });
    assert.equal(calls.length, 1);

    const unblocked = await service.unblockUser({
      actor,
      targetId: BLOCKED_USER_ID,
      headers: new Headers(),
      requestId: "req-unblock",
    });
    assert.equal(unblocked.success, true);
    assert.equal(unblocked.changed, true);
    assert.equal(calls[1].method, "unbanUser");
    assert.equal(database.auditEvents.inserted.at(-1).action, "USER_UNBLOCKED");
  });

  it("protects self and the last active Super Admin from block/delete", async () => {
    const { service, calls } = makeService();
    const actor = { id: SUPER_ADMIN_ID, email: "super@example.test", role: "super_admin" };
    await assert.rejects(
      service.blockUser({ actor, targetId: SUPER_ADMIN_ID, headers: new Headers() }),
      (error) =>
        error instanceof UserManagementError &&
        error.code === "CANNOT_MODIFY_SELF" &&
        error.status === 400
    );
    await assert.rejects(
      service.deleteUser({ actor: { id: ADMIN_ID, role: "admin" }, targetId: ADMIN_ID, headers: new Headers() }),
      (error) => error.code === "CANNOT_MODIFY_SELF"
    );
    const otherActor = { id: ADMIN_ID, email: "admin@example.test", role: "super_admin" };
    await assert.rejects(
      service.blockUser({ actor: otherActor, targetId: SUPER_ADMIN_ID, headers: new Headers() }),
      (error) =>
        error instanceof UserManagementError &&
        error.code === "LAST_SUPER_ADMIN_PROTECTED" &&
        error.status === 409
    );
    await assert.rejects(
      service.deleteUser({ actor: otherActor, targetId: SUPER_ADMIN_ID, headers: new Headers() }),
      (error) => error.code === "LAST_SUPER_ADMIN_PROTECTED"
    );
    assert.equal(calls.length, 0);
  });

  it("deletes a user through Better Auth, verifies removal, and rejects invalid ids/errors safely", async () => {
    const { service, calls, database } = makeService();
    const actor = { id: SUPER_ADMIN_ID, email: "super@example.test", role: "super_admin" };
    const deleted = await service.deleteUser({
      actor,
      targetId: USER_ID,
      headers: new Headers(),
      requestId: "req-delete",
    });
    assert.equal(deleted.success, true);
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.auditRecorded, true);
    assert.equal(calls[0].method, "removeUser");
    assert.equal(database.auditEvents.inserted.at(-1).action, "USER_DELETED");
    assert.equal(
      await database.collection("user").findOne({ _id: new ObjectId(USER_ID) }),
      null
    );
    await assert.rejects(
      service.deleteUser({ actor, targetId: "not-an-id", headers: new Headers() }),
      (error) => error.code === "INVALID_USER_ID"
    );
    const missing = "650000000000000000000999";
    await assert.rejects(
      service.deleteUser({ actor, targetId: missing, headers: new Headers() }),
      (error) => error.status === 404 && error.code === "USER_NOT_FOUND"
    );
    const { service: fresh, setBanError: setFreshBanError, calls: freshCalls } = makeService();
    setFreshBanError(Object.assign(new Error("denied"), { statusCode: 403 }));
    await assert.rejects(
      fresh.blockUser({ actor, targetId: ADMIN_ID, headers: new Headers() }),
      (error) => error instanceof UserManagementError && error.status === 403 && error.code === "FORBIDDEN"
    );
    assert.equal(freshCalls.length, 1);
  });

  it("changes roles only between user and admin, protects self/Super Admin, and lists audit events safely", async () => {
    const { service, calls, database } = makeService();
    const actor = { id: SUPER_ADMIN_ID, email: "super@example.test", role: "super_admin" };
    const promoted = await service.changeRole({
      actor,
      targetId: USER_ID,
      role: "admin",
      headers: new Headers(),
      requestId: "req-role",
    });
    assert.deepEqual(promoted, {
      success: true,
      changed: true,
      userId: USER_ID,
      role: "admin",
      auditRecorded: true,
    });
    assert.equal(calls.at(-1).method, "setRole");
    assert.deepEqual(calls.at(-1).input.body, { userId: USER_ID, role: "admin" });
    assert.equal(database.auditEvents.inserted.at(-1).action, "USER_ROLE_CHANGED");
    assert.deepEqual(database.auditEvents.inserted.at(-1).metadata, {
      previousRole: "user",
      newRole: "admin",
    });

    const idempotent = await service.changeRole({
      actor,
      targetId: ADMIN_ID,
      role: "admin",
      headers: new Headers(),
    });
    assert.equal(idempotent.changed, false);

    for (const role of ["super_admin", "owner", "", null]) {
      await assert.rejects(
        service.changeRole({ actor, targetId: USER_ID, role, headers: new Headers() }),
        (error) => error.code === "ROLE_CHANGE_NOT_ALLOWED"
      );
    }
    await assert.rejects(
      service.changeRole({
        actor,
        targetId: SUPER_ADMIN_ID,
        role: "user",
        headers: new Headers(),
      }),
      (error) => error.code === "CANNOT_MODIFY_SELF"
    );
    await assert.rejects(
      service.changeRole({
        actor: { id: ADMIN_ID, role: "super_admin" },
        targetId: SUPER_ADMIN_ID,
        role: "user",
        headers: new Headers(),
      }),
      (error) => error.code === "SUPER_ADMIN_PROTECTED"
    );

    const events = await service.listAuditEvents();
    assert.equal(events.length, database.auditEvents.documents.length);
    assert.equal(events[0].action, "USER_ROLE_CHANGED");
    assert.ok(events[0].timestamp);
    assert.equal(JSON.stringify(events).includes("hashed-secret"), false);
  });

  it("rejects overlong block reasons and verifies failed deletion cannot claim success", async () => {
    const { service, setRemoveError } = makeService();
    const actor = { id: SUPER_ADMIN_ID, role: "super_admin" };
    await assert.rejects(
      service.blockUser({
        actor,
        targetId: ADMIN_ID,
        reason: "x".repeat(201),
        headers: new Headers(),
      }),
      (error) => error.code === "INVALID_REASON"
    );
    const { service: failing, setRemoveError: setError } = makeService();
    setError(new Error("database write failed"));
    await assert.rejects(
      failing.deleteUser({ actor, targetId: USER_ID, headers: new Headers() }),
      /database write failed/
    );
  });
});
