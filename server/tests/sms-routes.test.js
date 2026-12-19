import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "../app.js";

const frontendOrigin = "http://localhost:3000";
const now = new Date();
const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
const sessions = new Map([
  [
    "session=admin",
    {
      session: { id: "session-admin", createdAt: now, expiresAt: future },
      user: {
        id: "650000000000000000000601",
        email: "admin@example.test",
        name: "Admin",
        emailVerified: true,
        role: "admin",
      },
    },
  ],
  [
    "session=super",
    {
      session: { id: "session-super", createdAt: now, expiresAt: future },
      user: {
        id: "650000000000000000000602",
        email: "super@example.test",
        name: "Super Admin",
        emailVerified: true,
        role: "super_admin",
      },
    },
  ],
  [
    "session=user",
    {
      session: { id: "session-user", createdAt: now, expiresAt: future },
      user: {
        id: "650000000000000000000603",
        email: "user@example.test",
        name: "User",
        emailVerified: true,
        role: "user",
      },
    },
  ],
]);

const calls = [];
let nextError = null;
let nextCreated = true;
const smsService = {
  getProviderStatus() {
    calls.push({ method: "getProviderStatus" });
    return { provider: "mock", mode: "test", configured: true, checks: [] };
  },
  async listMessages(payload) {
    calls.push({ method: "listMessages", payload });
    if (nextError) {
      const error = nextError;
      nextError = null;
      throw error;
    }
    return { messages: [], summary: { total: 0, accepted: 0, delivered: 0, failed: 0, testMessages: 0 } };
  },
  async getMessage(payload) {
    calls.push({ method: "getMessage", payload });
    return { message: { id: payload.messageId } };
  },
  async sendSms(payload) {
    calls.push({ method: "sendSms", payload });
    if (nextError) {
      const error = nextError;
      nextError = null;
      throw error;
    }
    return {
      message: { id: "message-1", status: "PROVIDER_ACCEPTED" },
      created: nextCreated,
    };
  },
};

let server;
let baseUrl;
const app = createApp({
  authHandler: (_request, response) => response.status(200).end("auth"),
  getSession: async (request) => sessions.get(request.get("cookie")) ?? null,
  frontendOrigin,
  smsService,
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

describe("SMS routes", () => {
  it("requires authentication, denies User, and restricts provider status to Super Admin", async () => {
    for (const [method, path] of [
      ["GET", "/api/v1/admin/sms"],
      ["GET", "/api/v1/admin/sms/650000000000000000000701"],
      ["GET", "/api/v1/admin/sms/provider-status"],
      ["POST", "/api/v1/admin/sms/send"],
    ]) {
      const unauth = await fetch(`${baseUrl}${path}`, {
        method,
        headers: method === "POST" ? { origin: frontendOrigin, "content-type": "application/json" } : undefined,
        body: method === "POST" ? "{}" : undefined,
      });
      assert.equal(unauth.status, 401, `unauth ${method} ${path}`);
      const user = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          cookie: "session=user",
          ...(method === "POST" ? { origin: frontendOrigin, "content-type": "application/json" } : {}),
        },
        body: method === "POST" ? "{}" : undefined,
      });
      assert.equal(user.status, 403, `user ${method} ${path}`);
    }
    const adminProviderStatus = await fetch(
      `${baseUrl}/api/v1/admin/sms/provider-status`,
      { headers: { cookie: "session=admin" } }
    );
    assert.equal(adminProviderStatus.status, 403);
    assert.equal(calls.length, 0);
  });

  it("allows Admin to list/get/send own SMS and Super Admin to also read provider status", async () => {
    for (const [cookie, expectedId] of [
      ["session=admin", "650000000000000000000601"],
      ["session=super", "650000000000000000000602"],
    ]) {
      const list = await fetch(`${baseUrl}/api/v1/admin/sms`, {
        headers: { cookie },
      });
      assert.equal(list.status, 200);
      assert.equal(calls.at(-1).method, "listMessages");
      assert.equal(calls.at(-1).payload.actor.id, expectedId);

      nextCreated = true;
      const sent = await fetch(`${baseUrl}/api/v1/admin/sms/send`, {
        method: "POST",
        headers: {
          cookie,
          origin: frontendOrigin,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          recipient: "+8801711000001",
          senderIdId: "650000000000000000000511",
          text: "Hello",
          idempotencyKey: "idem-route-1",
        }),
      });
      assert.equal(sent.status, 201);
      assert.equal(calls.at(-1).method, "sendSms");
      assert.equal(calls.at(-1).payload.actor.id, expectedId);
      assert.equal(calls.at(-1).payload.body.recipient, "+8801711000001");
      assert.equal(typeof calls.at(-1).payload.requestId, "string");

      nextCreated = false;
      const replay = await fetch(`${baseUrl}/api/v1/admin/sms/send`, {
        method: "POST",
        headers: {
          cookie,
          origin: frontendOrigin,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          recipient: "+8801711000001",
          senderIdId: "650000000000000000000511",
          text: "Hello",
          idempotencyKey: "idem-route-1",
        }),
      });
      assert.equal(replay.status, 200);

      const detail = await fetch(
        `${baseUrl}/api/v1/admin/sms/650000000000000000000701`,
        { headers: { cookie } }
      );
      assert.equal(detail.status, 200);
      assert.equal(calls.at(-1).method, "getMessage");
      assert.equal(calls.at(-1).payload.messageId, "650000000000000000000701");
    }

    const providerStatus = await fetch(
      `${baseUrl}/api/v1/admin/sms/provider-status`,
      { headers: { cookie: "session=super" } }
    );
    assert.equal(providerStatus.status, 200);
    assert.equal(calls.at(-1).method, "getProviderStatus");
    const body = await providerStatus.json();
    assert.equal(body.data.provider, "mock");
    assert.equal(body.data.configured, true);
  });

  it("requires trusted origin for send and returns safe service errors", async () => {
    const before = calls.length;
    const untrusted = await fetch(`${baseUrl}/api/v1/admin/sms/send`, {
      method: "POST",
      headers: {
        cookie: "session=admin",
        origin: "https://untrusted.example",
        "content-type": "application/json",
      },
      body: JSON.stringify({}),
    });
    assert.equal(untrusted.status, 403);
    assert.equal((await untrusted.json()).error.code, "ORIGIN_NOT_ALLOWED");
    assert.equal(calls.length, before);

    nextError = Object.assign(new Error("Choose an approved Sender ID available to your account."), {
      status: 400,
      code: "SENDER_ID_NOT_AVAILABLE",
    });
    const response = await fetch(`${baseUrl}/api/v1/admin/sms`, {
      headers: { cookie: "session=admin" },
    });
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.error.code, "SENDER_ID_NOT_AVAILABLE");
    assert.ok(body.error.requestId);
  });
});
