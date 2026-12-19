import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "../app.js";

const frontendOrigin = "http://localhost:3000";
const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
const now = new Date();

const sessions = new Map([
  [
    "session=user",
    {
      session: {
        id: "session-current-user",
        token: "token-current-user",
        createdAt: now,
        expiresAt: future,
      },
      user: {
        id: "650000000000000000000101",
        email: "user@example.test",
        name: "User One",
        emailVerified: true,
        role: "user",
      },
    },
  ],
  [
    "session=admin",
    {
      session: {
        id: "session-current-admin",
        token: "token-current-admin",
        createdAt: now,
        expiresAt: future,
      },
      user: {
        id: "650000000000000000000102",
        email: "admin@example.test",
        name: "Admin One",
        emailVerified: true,
        role: "admin",
      },
    },
  ],
  [
    "session=super",
    {
      session: {
        id: "session-current-super",
        token: "token-current-super",
        createdAt: now,
        expiresAt: future,
      },
      user: {
        id: "650000000000000000000103",
        email: "super@example.test",
        name: "Super Admin",
        emailVerified: true,
        role: "super_admin",
      },
    },
  ],
]);

const calls = [];
let nextError = null;
const accountService = {
  async getAccountOverview(payload) {
    calls.push({ method: "getAccountOverview", payload });
    if (nextError) {
      const error = nextError;
      nextError = null;
      throw error;
    }
    return {
      profile: { id: payload.actor.id, email: payload.actor.email },
      preferences: {},
      sessions: { total: 0, items: [] },
    };
  },
  async updateProfile(payload) {
    calls.push({ method: "updateProfile", payload });
    return { profile: { name: payload.body?.name ?? "" }, changed: true };
  },
  async updatePreferences(payload) {
    calls.push({ method: "updatePreferences", payload });
    return { preferences: payload.body ?? {} };
  },
  async changePassword(payload) {
    calls.push({ method: "changePassword", payload });
    return { success: true, passwordChanged: true };
  },
  async uploadAvatar(payload) {
    calls.push({ method: "uploadAvatar", payload });
    return {
      profile: { image: "https://i.ibb.co/abc/avatar.png" },
      changed: true,
    };
  },
  async removeAvatar(payload) {
    calls.push({ method: "removeAvatar", payload });
    return { profile: { image: null }, changed: true };
  },
  async revokeSession(payload) {
    calls.push({ method: "revokeSession", payload });
    return { success: true, revoked: true, sessionId: payload.sessionId };
  },
  async revokeOtherSessions(payload) {
    calls.push({ method: "revokeOtherSessions", payload });
    return { success: true, revokedCount: 1 };
  },
};

let server;
let baseUrl;
const app = createApp({
  authHandler: (_request, response) => response.status(200).end("auth"),
  getSession: async (request) => sessions.get(request.get("cookie")) ?? null,
  frontendOrigin,
  accountService,
});

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe("Account settings routes", () => {
  it("requires authentication for every account route", async () => {
    for (const [method, path] of [
      ["GET", "/api/v1/admin/account"],
      ["PATCH", "/api/v1/admin/account/profile"],
      ["PATCH", "/api/v1/admin/account/preferences"],
      ["POST", "/api/v1/admin/account/password"],
      ["POST", "/api/v1/admin/account/avatar"],
      ["DELETE", "/api/v1/admin/account/avatar"],
      ["POST", "/api/v1/admin/account/sessions/revoke-others"],
      ["POST", "/api/v1/admin/account/sessions/6500000000000000000000c2/revoke"],
    ]) {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers:
          method === "GET"
            ? undefined
            : { origin: frontendOrigin, "content-type": "application/json" },
        body: method === "GET" || method === "DELETE" ? undefined : "{}",
      });
      assert.equal(response.status, 401, `${method} ${path}`);
    }
    assert.equal(calls.length, 0);
  });

  it("allows every active role to use all self-service account routes with trusted session context", async () => {
    const roleCookies = [
      ["session=user", "650000000000000000000101", "session-current-user"],
      ["session=admin", "650000000000000000000102", "session-current-admin"],
      ["session=super", "650000000000000000000103", "session-current-super"],
    ];
    for (const [cookie, expectedId, expectedSessionId] of roleCookies) {
      const getResponse = await fetch(`${baseUrl}/api/v1/admin/account`, {
        headers: { cookie },
      });
      assert.equal(getResponse.status, 200);
      const getCall = calls.at(-1);
      assert.equal(getCall.method, "getAccountOverview");
      assert.equal(getCall.payload.actor.id, expectedId);
      assert.equal(getCall.payload.currentSessionId, expectedSessionId);
      assert.ok(getCall.payload.currentSessionToken);

      const profileResponse = await fetch(
        `${baseUrl}/api/v1/admin/account/profile`,
        {
          method: "PATCH",
          headers: {
            cookie,
            origin: frontendOrigin,
            "content-type": "application/json",
          },
          body: JSON.stringify({ name: "Updated Name", profileNote: "Note" }),
        }
      );
      assert.equal(profileResponse.status, 200);
      const profileCall = calls.at(-1);
      assert.equal(profileCall.method, "updateProfile");
      assert.equal(profileCall.payload.actor.id, expectedId);
      assert.deepEqual(profileCall.payload.body, {
        name: "Updated Name",
        profileNote: "Note",
      });
      assert.ok(profileCall.payload.headers instanceof Headers);
      assert.equal(typeof profileCall.payload.requestId, "string");

      const preferencesResponse = await fetch(
        `${baseUrl}/api/v1/admin/account/preferences`,
        {
          method: "PATCH",
          headers: {
            cookie,
            origin: frontendOrigin,
            "content-type": "application/json",
          },
          body: JSON.stringify({ timezone: "UTC" }),
        }
      );
      assert.equal(preferencesResponse.status, 200);
      assert.deepEqual(calls.at(-1).payload.body, { timezone: "UTC" });

      const passwordResponse = await fetch(
        `${baseUrl}/api/v1/admin/account/password`,
        {
          method: "POST",
          headers: {
            cookie,
            origin: frontendOrigin,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            currentPassword: "OldPassword!2026",
            newPassword: "NewPassword!2026",
          }),
        }
      );
      assert.equal(passwordResponse.status, 200);
      const passwordCall = calls.at(-1);
      assert.equal(passwordCall.method, "changePassword");
      assert.equal(passwordCall.payload.actor.id, expectedId);
      assert.deepEqual(passwordCall.payload.body, {
        currentPassword: "OldPassword!2026",
        newPassword: "NewPassword!2026",
      });
      const passwordBody = JSON.stringify(await passwordResponse.json());
      assert.equal(passwordBody.includes("OldPassword!2026"), false);
      assert.equal(passwordBody.includes("NewPassword!2026"), false);

      const avatarResponse = await fetch(
        `${baseUrl}/api/v1/admin/account/avatar`,
        {
          method: "POST",
          headers: {
            cookie,
            origin: frontendOrigin,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            imageDataUrl: "data:image/png;base64,AAAA",
          }),
        }
      );
      assert.equal(avatarResponse.status, 200);
      const avatarCall = calls.at(-1);
      assert.equal(avatarCall.method, "uploadAvatar");
      assert.equal(avatarCall.payload.actor.id, expectedId);
      assert.deepEqual(avatarCall.payload.body, {
        imageDataUrl: "data:image/png;base64,AAAA",
      });
      assert.ok(avatarCall.payload.headers instanceof Headers);

      const removeAvatarResponse = await fetch(
        `${baseUrl}/api/v1/admin/account/avatar`,
        {
          method: "DELETE",
          headers: { cookie, origin: frontendOrigin },
        }
      );
      assert.equal(removeAvatarResponse.status, 200);
      assert.equal(calls.at(-1).method, "removeAvatar");
      assert.equal(calls.at(-1).payload.actor.id, expectedId);

      const revokeOthersResponse = await fetch(
        `${baseUrl}/api/v1/admin/account/sessions/revoke-others`,
        {
          method: "POST",
          headers: { cookie, origin: frontendOrigin },
        }
      );
      assert.equal(revokeOthersResponse.status, 200);
      assert.equal(calls.at(-1).method, "revokeOtherSessions");
      assert.equal(calls.at(-1).payload.actor.id, expectedId);

      const revokeOneResponse = await fetch(
        `${baseUrl}/api/v1/admin/account/sessions/6500000000000000000000c2/revoke`,
        {
          method: "POST",
          headers: { cookie, origin: frontendOrigin },
        }
      );
      assert.equal(revokeOneResponse.status, 200);
      const revokeCall = calls.at(-1);
      assert.equal(revokeCall.method, "revokeSession");
      assert.equal(revokeCall.payload.sessionId, "6500000000000000000000c2");
    }
  });

  it("requires the exact trusted frontend origin for account mutations", async () => {
    const before = calls.length;
    for (const [method, path] of [
      ["PATCH", "/api/v1/admin/account/profile"],
      ["PATCH", "/api/v1/admin/account/preferences"],
      ["POST", "/api/v1/admin/account/password"],
      ["POST", "/api/v1/admin/account/avatar"],
      ["DELETE", "/api/v1/admin/account/avatar"],
      ["POST", "/api/v1/admin/account/sessions/revoke-others"],
      ["POST", "/api/v1/admin/account/sessions/6500000000000000000000c2/revoke"],
    ]) {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          cookie: "session=user",
          origin: "https://untrusted.example",
          "content-type": "application/json",
        },
        body: method === "DELETE" ? undefined : "{}",
      });
      assert.equal(response.status, 403, `${method} ${path}`);
      assert.equal((await response.json()).error.code, "ORIGIN_NOT_ALLOWED");
    }
    assert.equal(calls.length, before);
  });

  it("exposes only safe error messages and codes from account service errors", async () => {
    nextError = Object.assign(new Error("Current password is incorrect."), {
      status: 400,
      code: "CURRENT_PASSWORD_INCORRECT",
    });
    const response = await fetch(`${baseUrl}/api/v1/admin/account`, {
      headers: { cookie: "session=user" },
    });
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.error.code, "CURRENT_PASSWORD_INCORRECT");
    assert.equal(body.error.message, "Current password is incorrect.");
    assert.ok(body.error.requestId);

    nextError = Object.assign(new Error("Account settings are temporarily unavailable."), {
      status: 503,
      code: "ACCOUNT_SETTINGS_UNAVAILABLE",
      expose: true,
    });
    const unavailable = await fetch(`${baseUrl}/api/v1/admin/account`, {
      headers: { cookie: "session=user" },
    });
    assert.equal(unavailable.status, 503);
    assert.equal((await unavailable.json()).error.code, "ACCOUNT_SETTINGS_UNAVAILABLE");
    assert.equal(unavailable.headers.get("retry-after"), "5");
  });
});
