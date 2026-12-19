import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "../app.js";

const frontendOrigin = "http://localhost:3000";
let readinessReady = true;
let authCalls = 0;
let server;
let baseUrl;

const app = createApp({
  authHandler: (_request, response) => {
    authCalls += 1;
    response.status(200).end("auth-handler");
  },
  getSession: async () => null,
  frontendOrigin,
  signupReadiness: async () => {
    if (!readinessReady) throw new Error("index not ready");
  },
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

describe("public signup database readiness gate", () => {
  it("fails closed with 503 when the user.email unique index is not ready", async () => {
    readinessReady = false;
    const callsBefore = authCalls;
    const response = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { origin: frontendOrigin, "content-type": "application/json" },
      body: JSON.stringify({
        name: "Public User",
        email: "public@example.test",
        password: "password-1234",
      }),
    });
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("retry-after"), "5");
    assert.equal(authCalls, callsBefore);
    const body = await response.json();
    assert.equal(body.error.code, "SERVICE_UNAVAILABLE");
    assert.equal(JSON.stringify(body).includes("index not ready"), false);
  });

  it("forwards signup to Better Auth once readiness succeeds", async () => {
    readinessReady = true;
    const callsBefore = authCalls;
    const response = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { origin: frontendOrigin, "content-type": "application/json" },
      body: JSON.stringify({
        name: "Public User",
        email: "public@example.test",
        password: "password-1234",
      }),
    });
    assert.equal(response.status, 200);
    assert.equal(authCalls, callsBefore + 1);
    assert.equal(await response.text(), "auth-handler");
  });
});
