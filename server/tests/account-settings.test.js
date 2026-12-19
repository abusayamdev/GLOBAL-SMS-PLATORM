import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ObjectId } from "mongodb";
import {
  createAccountSettingsService,
  AccountSettingsError,
} from "../account/account-settings.js";
import { ImageHostingError } from "../sender-ids/image-hosting.js";

const USER_ID = "650000000000000000000011";
const OTHER_USER_ID = "650000000000000000000012";
const SESSION_CURRENT_ID = "6500000000000000000000c1";
const SESSION_OTHER_ID = "6500000000000000000000c2";
const SESSION_EXPIRED_ID = "6500000000000000000000c3";
const SESSION_FOREIGN_ID = "6500000000000000000000c4";
const NOW = new Date("2026-12-20T12:00:00.000Z");
const FUTURE = new Date("2026-12-27T12:00:00.000Z");
const PAST = new Date("2026-12-19T12:00:00.000Z");

function comparable(value) {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "object" && typeof value.toString === "function") {
    return value.toString();
  }
  return value;
}

function matches(document, filter) {
  if (!filter) return true;
  for (const [key, expected] of Object.entries(filter)) {
    const actual = document[key];
    if (key === "$or") {
      if (!expected.some((part) => matches(document, part))) return false;
      continue;
    }
    if (expected && typeof expected === "object" && !Array.isArray(expected)) {
      if ("$in" in expected) {
        if (!expected.$in.some((item) => comparable(actual) === comparable(item))) {
          return false;
        }
        continue;
      }
      if ("$gt" in expected) {
        const left = actual instanceof Date ? actual.getTime() : new Date(actual).getTime();
        const right =
          expected.$gt instanceof Date
            ? expected.$gt.getTime()
            : new Date(expected.$gt).getTime();
        if (!(left > right)) return false;
        continue;
      }
    }
    if (comparable(actual) !== comparable(expected)) return false;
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
      async toArray() {
        return rows;
      },
    };
    return query;
  }

  async findOne(filter) {
    return this.documents.find((document) => matches(document, filter)) ?? null;
  }

  async insertOne(document) {
    const saved = { _id: new ObjectId(), ...document };
    this.inserted.push(saved);
    this.documents.push(saved);
    return { insertedId: saved._id };
  }

  async updateOne(filter, update) {
    const target = this.documents.find((document) => matches(document, filter));
    if (!target) return { modifiedCount: 0 };
    Object.assign(target, update.$set ?? {});
    return { modifiedCount: 1 };
  }
}

function createInitialData(overrides = {}) {
  return {
    user: overrides.users ?? [
      {
        _id: new ObjectId(USER_ID),
        name: "User One",
        email: "user@example.test",
        role: "user",
        emailVerified: true,
        banned: false,
        image: null,
        profileNote: "Existing note",
        preferences: {
          reportNotifications: false,
          securityReminders: true,
          productAnnouncements: true,
          timezone: "Asia/Dhaka",
        },
        password: "must-not-leak-password",
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        updatedAt: new Date("2026-12-01T10:00:00.000Z"),
        lastLoginAt: new Date("2026-12-19T08:00:00.000Z"),
        loginCount: 4,
      },
    ],
    session: overrides.sessions ?? [
      {
        _id: new ObjectId(SESSION_CURRENT_ID),
        userId: new ObjectId(USER_ID),
        token: "current-secret-token",
        createdAt: new Date("2026-12-20T11:00:00.000Z"),
        updatedAt: new Date("2026-12-20T11:00:00.000Z"),
        expiresAt: FUTURE,
        userAgent: "Current Browser",
      },
      {
        _id: new ObjectId(SESSION_OTHER_ID),
        userId: new ObjectId(USER_ID),
        token: "other-secret-token",
        createdAt: new Date("2026-12-19T11:00:00.000Z"),
        updatedAt: new Date("2026-12-19T11:00:00.000Z"),
        expiresAt: FUTURE,
        userAgent: "Other Browser",
      },
      {
        _id: new ObjectId(SESSION_EXPIRED_ID),
        userId: new ObjectId(USER_ID),
        token: "expired-secret-token",
        createdAt: new Date("2026-12-10T11:00:00.000Z"),
        updatedAt: new Date("2026-12-10T11:00:00.000Z"),
        expiresAt: PAST,
        userAgent: "Old Browser",
      },
      {
        _id: new ObjectId(SESSION_FOREIGN_ID),
        userId: new ObjectId(OTHER_USER_ID),
        token: "foreign-secret-token",
        createdAt: new Date("2026-12-20T09:00:00.000Z"),
        updatedAt: new Date("2026-12-20T09:00:00.000Z"),
        expiresAt: FUTURE,
        userAgent: "Foreign Browser",
      },
    ],
    account: overrides.accounts ?? [
      {
        _id: new ObjectId("6500000000000000000000d1"),
        userId: new ObjectId(USER_ID),
        providerId: "credential",
        password: "hashed-secret-password",
      },
    ],
    audit_events: [],
  };
}

function makeService(overrides = {}) {
  const data = createInitialData(overrides);
  const collections = new Map(
    Object.entries(data).map(([name, docs]) => [name, new FakeCollection(docs)])
  );
  const database = {
    collection(name) {
      if (!collections.has(name)) collections.set(name, new FakeCollection());
      return collections.get(name);
    },
  };
  const calls = [];
  const errors = {};
  const sessions = database.collection("session");
  const users = database.collection("user");
  const auth = {
    api: {
      async updateUser(input) {
        calls.push({ method: "updateUser", input });
        if (errors.updateUser) throw errors.updateUser;
        const target = users.documents.find(
          (document) => String(document._id) === USER_ID
        );
        if (target) {
          if ("name" in input.body) target.name = input.body.name;
          if ("image" in input.body) target.image = input.body.image;
          target.updatedAt = new Date(NOW);
        }
        return { status: true };
      },
      async changePassword(input) {
        calls.push({ method: "changePassword", input });
        if (errors.changePassword) throw errors.changePassword;
        return { token: null, user: { id: USER_ID, email: "user@example.test" } };
      },
      async revokeSession(input) {
        calls.push({ method: "revokeSession", input });
        if (errors.revokeSession) throw errors.revokeSession;
        const index = sessions.documents.findIndex(
          (document) => document.token === input.body.token
        );
        if (index >= 0) sessions.documents.splice(index, 1);
        return { status: true };
      },
      async revokeOtherSessions(input) {
        calls.push({ method: "revokeOtherSessions", input });
        if (errors.revokeOtherSessions) throw errors.revokeOtherSessions;
        sessions.documents = sessions.documents.filter(
          (document) => document.token === "current-secret-token"
        );
        return { status: true };
      },
    },
  };
  if (overrides.omitAuthMethods) {
    for (const name of overrides.omitAuthMethods) delete auth.api[name];
  }
  const imageUploads = [];
  const imageHost = overrides.imageHost ?? {
    async uploadDataUrl(dataUrl, options) {
      imageUploads.push({ dataUrl, options });
      return {
        url: "https://i.ibb.co/abc/avatar.png",
        displayUrl: "https://ibb.co/abc",
        thumbUrl: "https://i.ibb.co/abc/thumb.png",
        hostedBy: "imgbb",
        uploadedAt: "2026-12-20T12:00:00.000Z",
      };
    },
  };
  const service = createAccountSettingsService({
    database,
    auth,
    imageHost,
    now: () => NOW,
  });
  return { service, database, calls, errors, imageUploads };
}

function actor() {
  return {
    id: USER_ID,
    email: "user@example.test",
    name: "User One",
    role: "user",
  };
}

describe("Account settings service", () => {
  it("returns safe profile, preferences and active own sessions without tokens or password hashes", async () => {
    const { service } = makeService();
    const result = await service.getAccountOverview({
      actor: actor(),
      currentSessionId: SESSION_CURRENT_ID,
      currentSessionToken: "current-secret-token",
    });
    assert.equal(result.profile.id, USER_ID);
    assert.equal(result.profile.name, "User One");
    assert.equal(result.profile.email, "user@example.test");
    assert.equal(result.profile.profileNote, "Existing note");
    assert.equal(result.profile.loginCount, 4);
    assert.equal(result.profile.hasCredentialAccount, true);
    assert.deepEqual(result.profile.providers, ["credential"]);
    assert.deepEqual(result.preferences, {
      reportNotifications: false,
      securityReminders: true,
      productAnnouncements: true,
      timezone: "Asia/Dhaka",
    });
    assert.equal(result.sessions.total, 2);
    assert.equal(result.sessions.items[0].id, SESSION_CURRENT_ID);
    assert.equal(result.sessions.items[0].current, true);
    assert.equal(result.sessions.items[1].id, SESSION_OTHER_ID);
    assert.equal(result.sessions.items[1].current, false);
    assert.equal(
      result.sessions.items.some((session) => session.id === SESSION_EXPIRED_ID),
      false
    );
    assert.equal(
      result.sessions.items.some((session) => session.id === SESSION_FOREIGN_ID),
      false
    );
    const serialized = JSON.stringify(result);
    for (const forbidden of [
      "current-secret-token",
      "other-secret-token",
      "must-not-leak-password",
      "hashed-secret-password",
    ]) {
      assert.equal(serialized.includes(forbidden), false);
    }
  });

  it("uses safe default preferences for users without stored preferences", async () => {
    const { service } = makeService({
      users: [
        {
          _id: new ObjectId(USER_ID),
          name: "User One",
          email: "user@example.test",
          role: "user",
          emailVerified: true,
          createdAt: new Date("2026-12-01T10:00:00.000Z"),
          updatedAt: new Date("2026-12-01T10:00:00.000Z"),
        },
      ],
      accounts: [],
    });
    const result = await service.getAccountOverview({
      actor: actor(),
      currentSessionId: SESSION_CURRENT_ID,
    });
    assert.deepEqual(result.preferences, {
      reportNotifications: true,
      securityReminders: true,
      productAnnouncements: false,
      timezone: "UTC",
    });
    assert.equal(result.profile.hasCredentialAccount, false);
    assert.deepEqual(result.profile.providers, []);
  });

  it("updates name through Better Auth and profileNote in MongoDB, validates fields and audits safely", async () => {
    const { service, calls, database } = makeService();
    const headers = new Headers({ cookie: "better-auth.session_token=current" });
    const updated = await service.updateProfile({
      actor: actor(),
      body: { name: "  Updated Name  ", profileNote: "  New note  " },
      headers,
      requestId: "req-profile",
    });
    assert.equal(updated.profile.name, "Updated Name");
    assert.equal(updated.profile.profileNote, "New note");
    assert.equal(updated.changed, true);
    assert.equal(updated.auditRecorded, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "updateUser");
    assert.deepEqual(calls[0].input.body, { name: "Updated Name" });
    assert.equal(calls[0].input.headers, headers);
    const stored = await database.collection("user").findOne({ email: "user@example.test" });
    assert.equal(stored.profileNote, "New note");
    const audit = database.collection("audit_events").inserted.at(-1);
    assert.equal(audit.action, "ACCOUNT_PROFILE_UPDATED");
    assert.deepEqual(audit.metadata, { changedFields: ["name", "profileNote"] });
    assert.equal(JSON.stringify(audit).includes("must-not-leak"), false);

    const same = await service.updateProfile({
      actor: actor(),
      body: { name: "Updated Name", profileNote: "New note" },
      headers,
    });
    assert.equal(same.changed, false);
    assert.equal(same.auditRecorded, false);
    assert.equal(calls.length, 1);

    for (const [body, code] of [
      [{ role: "super_admin" }, "INVALID_REQUEST"],
      [{}, "NO_PROFILE_FIELDS"],
      [{ name: "" }, "INVALID_NAME"],
      [{ name: "x".repeat(101) }, "INVALID_NAME"],
      [{ name: "Bad\u0000Name" }, "INVALID_NAME"],
      [{ profileNote: 42 }, "INVALID_PROFILE_NOTE"],
      [{ profileNote: "x".repeat(301) }, "INVALID_PROFILE_NOTE"],
    ]) {
      await assert.rejects(
        service.updateProfile({ actor: actor(), body, headers }),
        (error) => error instanceof AccountSettingsError && error.code === code
      );
    }
  });

  it("updates preferences with strict boolean/timezone validation and persistence verification", async () => {
    const { service, database } = makeService();
    const result = await service.updatePreferences({
      actor: actor(),
      body: {
        reportNotifications: true,
        securityReminders: false,
        productAnnouncements: true,
        timezone: "Europe/London",
      },
      requestId: "req-preferences",
    });
    assert.deepEqual(result.preferences, {
      reportNotifications: true,
      securityReminders: false,
      productAnnouncements: true,
      timezone: "Europe/London",
    });
    assert.equal(result.auditRecorded, true);
    const stored = await database.collection("user").findOne({ email: "user@example.test" });
    assert.deepEqual(stored.preferences, result.preferences);
    const audit = database.collection("audit_events").inserted.at(-1);
    assert.equal(audit.action, "ACCOUNT_PREFERENCES_UPDATED");
    assert.deepEqual(audit.metadata, {
      changedFields: [
        "reportNotifications",
        "securityReminders",
        "productAnnouncements",
        "timezone",
      ],
    });

    const partial = await service.updatePreferences({
      actor: actor(),
      body: { timezone: "UTC" },
    });
    assert.equal(partial.preferences.timezone, "UTC");
    assert.equal(partial.preferences.reportNotifications, true);

    for (const [body, code] of [
      [{}, "NO_PREFERENCE_FIELDS"],
      [{ role: "super_admin" }, "INVALID_REQUEST"],
      [{ reportNotifications: "yes" }, "INVALID_PREFERENCE"],
      [{ timezone: "Mars/Olympus" }, "INVALID_TIMEZONE"],
      [{ timezone: 5 }, "INVALID_TIMEZONE"],
    ]) {
      await assert.rejects(
        service.updatePreferences({ actor: actor(), body }),
        (error) => error instanceof AccountSettingsError && error.code === code
      );
    }
  });

  it("uploads and removes a profile avatar via ImgBB adapter + Better Auth image field without storing bytes or secrets", async () => {
    const imageDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lK3Q6wAAAABJRU5ErkJggg==";
    const headers = new Headers({ cookie: "better-auth.session_token=current" });
    const { service, calls, database, imageUploads } = makeService();
    const uploaded = await service.uploadAvatar({
      actor: actor(),
      body: { imageDataUrl },
      headers,
      requestId: "req-avatar",
    });
    assert.equal(uploaded.profile.image, "https://i.ibb.co/abc/avatar.png");
    assert.equal(uploaded.changed, true);
    assert.equal(uploaded.auditRecorded, true);
    assert.equal(imageUploads.length, 1);
    assert.equal(imageUploads[0].dataUrl, imageDataUrl);
    assert.equal(imageUploads[0].options.name, `avatar-${USER_ID}`);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "updateUser");
    assert.deepEqual(calls[0].input.body, {
      image: "https://i.ibb.co/abc/avatar.png",
    });
    assert.equal(calls[0].input.headers, headers);
    const stored = await database.collection("user").findOne({ email: "user@example.test" });
    assert.equal(stored.image, "https://i.ibb.co/abc/avatar.png");
    const audit = database.collection("audit_events").inserted.at(-1);
    assert.equal(audit.action, "ACCOUNT_AVATAR_UPDATED");
    assert.deepEqual(audit.metadata, { hostedBy: "imgbb", hasImage: true });
    const serialized = JSON.stringify({ uploaded, audit });
    assert.equal(serialized.includes("iVBORw0KGgo"), false);
    assert.equal(serialized.includes("imageDataUrl"), false);

    const removed = await service.removeAvatar({
      actor: actor(),
      headers,
      requestId: "req-avatar-remove",
    });
    assert.equal(removed.profile.image, null);
    assert.equal(removed.changed, true);
    assert.equal(removed.auditRecorded, true);
    assert.deepEqual(calls.at(-1).input.body, { image: null });
    assert.equal(database.collection("audit_events").inserted.at(-1).action, "ACCOUNT_AVATAR_REMOVED");

    const noop = await service.removeAvatar({ actor: actor(), headers });
    assert.equal(noop.changed, false);
    assert.equal(noop.auditRecorded, false);
    assert.equal(calls.length, 2);

    for (const [body, code] of [
      [{ role: "admin" }, "INVALID_REQUEST"],
      [{}, "INVALID_IMAGE"],
      [{ imageDataUrl: "" }, "INVALID_IMAGE"],
      [{ imageDataUrl: 123 }, "INVALID_IMAGE"],
    ]) {
      await assert.rejects(
        service.uploadAvatar({ actor: actor(), body, headers }),
        (error) => error instanceof AccountSettingsError && error.code === code
      );
    }
  });

  it("maps ImgBB configuration/upstream failures safely and fails closed when avatar APIs are missing", async () => {
    const unconfigured = makeService({
      imageHost: {
        async uploadDataUrl() {
          throw new ImageHostingError(
            503,
            "IMAGE_HOSTING_NOT_CONFIGURED",
            "Image upload is not configured."
          );
        },
      },
    });
    await assert.rejects(
      unconfigured.service.uploadAvatar({
        actor: actor(),
        body: { imageDataUrl: "data:image/png;base64,AAAA" },
        headers: new Headers(),
      }),
      (error) =>
        error instanceof AccountSettingsError &&
        error.status === 503 &&
        error.code === "IMAGE_HOSTING_NOT_CONFIGURED" &&
        error.expose === true
    );
    const unsafeHost = makeService({
      imageHost: {
        async uploadDataUrl() {
          return { url: "javascript:alert(1)", hostedBy: "imgbb" };
        },
      },
    });
    await assert.rejects(
      unsafeHost.service.uploadAvatar({
        actor: actor(),
        body: { imageDataUrl: "data:image/png;base64,AAAA" },
        headers: new Headers(),
      }),
      (error) => error.status === 503 && error.code === "IMAGE_UPLOAD_FAILED"
    );
  });

  it("changes password via Better Auth, validates inputs, maps wrong-password errors safely and audits without secrets", async () => {
    const { service, calls, database, errors } = makeService();
    const headers = new Headers({ cookie: "better-auth.session_token=current" });
    const result = await service.changePassword({
      actor: actor(),
      body: {
        currentPassword: "OldPassword!2026",
        newPassword: "NewPassword!2026",
      },
      headers,
      requestId: "req-password",
    });
    assert.deepEqual(result, {
      success: true,
      passwordChanged: true,
      auditRecorded: true,
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "changePassword");
    assert.deepEqual(calls[0].input.body, {
      currentPassword: "OldPassword!2026",
      newPassword: "NewPassword!2026",
      revokeOtherSessions: false,
    });
    assert.equal(calls[0].input.headers, headers);
    const audit = database.collection("audit_events").inserted.at(-1);
    assert.equal(audit.action, "ACCOUNT_PASSWORD_CHANGED");
    const serializedAudit = JSON.stringify(audit);
    assert.equal(serializedAudit.includes("OldPassword!2026"), false);
    assert.equal(serializedAudit.includes("NewPassword!2026"), false);

    for (const [body, code] of [
      [{ role: "admin" }, "INVALID_REQUEST"],
      [{ currentPassword: "", newPassword: "NewPassword!2026" }, "INVALID_CURRENT_PASSWORD"],
      [{ currentPassword: "OldPassword!2026", newPassword: "short" }, "INVALID_NEW_PASSWORD"],
      [
        { currentPassword: "OldPassword!2026", newPassword: "x".repeat(129) },
        "INVALID_NEW_PASSWORD",
      ],
      [
        { currentPassword: "SamePassword!2026", newPassword: "SamePassword!2026" },
        "PASSWORD_UNCHANGED",
      ],
    ]) {
      await assert.rejects(
        service.changePassword({ actor: actor(), body, headers }),
        (error) => error instanceof AccountSettingsError && error.code === code
      );
    }

    errors.changePassword = {
      statusCode: 400,
      body: { code: "INVALID_PASSWORD" },
      message: "raw message must not leak",
    };
    await assert.rejects(
      service.changePassword({
        actor: actor(),
        body: {
          currentPassword: "WrongPassword!2026",
          newPassword: "NewPassword!2026",
        },
        headers,
      }),
      (error) =>
        error instanceof AccountSettingsError &&
        error.status === 400 &&
        error.code === "CURRENT_PASSWORD_INCORRECT" &&
        error.message === "Current password is incorrect."
    );

    errors.changePassword = {
      statusCode: 400,
      body: { code: "CREDENTIAL_ACCOUNT_NOT_FOUND" },
    };
    await assert.rejects(
      service.changePassword({
        actor: actor(),
        body: {
          currentPassword: "OldPassword!2026",
          newPassword: "NewPassword!2026",
        },
        headers,
      }),
      (error) => error.code === "PASSWORD_NOT_SUPPORTED"
    );
  });

  it("revokes one owned session via Better Auth, protects current/foreign sessions and never returns tokens", async () => {
    const { service, calls, database } = makeService();
    const headers = new Headers({ cookie: "better-auth.session_token=current" });
    const revoked = await service.revokeSession({
      actor: actor(),
      sessionId: SESSION_OTHER_ID,
      headers,
      currentSessionId: SESSION_CURRENT_ID,
      currentSessionToken: "current-secret-token",
      requestId: "req-revoke-one",
    });
    assert.equal(revoked.success, true);
    assert.equal(revoked.revoked, true);
    assert.equal(revoked.sessionId, SESSION_OTHER_ID);
    assert.equal(revoked.auditRecorded, true);
    assert.equal(revoked.token, undefined);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "revokeSession");
    assert.deepEqual(calls[0].input.body, { token: "other-secret-token" });
    assert.equal(JSON.stringify(revoked).includes("other-secret-token"), false);
    assert.equal(
      await database.collection("session").findOne({ _id: new ObjectId(SESSION_OTHER_ID) }),
      null
    );
    assert.equal(
      database.collection("audit_events").inserted.at(-1).action,
      "ACCOUNT_SESSION_REVOKED"
    );

    await assert.rejects(
      service.revokeSession({
        actor: actor(),
        sessionId: "bad-id",
        headers,
        currentSessionId: SESSION_CURRENT_ID,
      }),
      (error) => error.code === "INVALID_SESSION_ID"
    );
    await assert.rejects(
      service.revokeSession({
        actor: actor(),
        sessionId: SESSION_CURRENT_ID,
        headers,
        currentSessionId: SESSION_CURRENT_ID,
      }),
      (error) => error.code === "CANNOT_REVOKE_CURRENT_SESSION"
    );
    await assert.rejects(
      service.revokeSession({
        actor: actor(),
        sessionId: SESSION_EXPIRED_ID,
        headers,
        currentSessionId: SESSION_CURRENT_ID,
      }),
      (error) => error.status === 404 && error.code === "SESSION_NOT_FOUND"
    );
    await assert.rejects(
      service.revokeSession({
        actor: actor(),
        sessionId: SESSION_FOREIGN_ID,
        headers,
        currentSessionId: SESSION_CURRENT_ID,
      }),
      (error) => error.status === 404 && error.code === "SESSION_NOT_FOUND"
    );
  });

  it("revokes all other active sessions, preserves current, and handles no-op/missing context", async () => {
    const { service, calls, database } = makeService();
    const headers = new Headers({ cookie: "better-auth.session_token=current" });
    const result = await service.revokeOtherSessions({
      actor: actor(),
      headers,
      currentSessionId: SESSION_CURRENT_ID,
      currentSessionToken: "current-secret-token",
      requestId: "req-revoke-others",
    });
    assert.deepEqual(result, {
      success: true,
      revokedCount: 1,
      auditRecorded: true,
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "revokeOtherSessions");
    const remaining = await database.collection("session").find({}).toArray();
    assert.equal(remaining.length, 1);
    assert.equal(String(remaining[0]._id), SESSION_CURRENT_ID);
    const audit = database.collection("audit_events").inserted.at(-1);
    assert.equal(audit.action, "ACCOUNT_SESSIONS_REVOKED");
    assert.deepEqual(audit.metadata, { revokedCount: 1 });
    assert.equal(JSON.stringify(audit).includes("secret-token"), false);

    const noop = await service.revokeOtherSessions({
      actor: actor(),
      headers,
      currentSessionId: SESSION_CURRENT_ID,
      currentSessionToken: "current-secret-token",
    });
    assert.equal(noop.revokedCount, 0);
    assert.equal(calls.length, 1);

    await assert.rejects(
      service.revokeOtherSessions({
        actor: actor(),
        headers,
        currentSessionId: "unknown-session-id",
      }),
      (error) => error.status === 401 && error.code === "UNAUTHENTICATED"
    );
  });

  it("fails closed with safe 503s when Better Auth methods are unavailable", async () => {
    const { service } = makeService({
      omitAuthMethods: [
        "updateUser",
        "changePassword",
        "revokeSession",
        "revokeOtherSessions",
      ],
    });
    const headers = new Headers();
    await assert.rejects(
      service.updateProfile({
        actor: actor(),
        body: { name: "Changed" },
        headers,
      }),
      (error) =>
        error.status === 503 &&
        error.code === "ACCOUNT_SETTINGS_UNAVAILABLE" &&
        error.expose === true
    );
    await assert.rejects(
      service.changePassword({
        actor: actor(),
        body: {
          currentPassword: "OldPassword!2026",
          newPassword: "NewPassword!2026",
        },
        headers,
      }),
      (error) => error.status === 503 && error.code === "ACCOUNT_SETTINGS_UNAVAILABLE"
    );
    await assert.rejects(
      service.revokeSession({
        actor: actor(),
        sessionId: SESSION_OTHER_ID,
        headers,
        currentSessionId: SESSION_CURRENT_ID,
      }),
      (error) => error.status === 503 && error.code === "ACCOUNT_SETTINGS_UNAVAILABLE"
    );
    await assert.rejects(
      service.revokeOtherSessions({
        actor: actor(),
        headers,
        currentSessionId: SESSION_CURRENT_ID,
        currentSessionToken: "current-secret-token",
      }),
      (error) => error.status === 503 && error.code === "ACCOUNT_SETTINGS_UNAVAILABLE"
    );
  });
});
