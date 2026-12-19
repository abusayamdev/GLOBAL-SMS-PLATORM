import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "../app.js";

const frontendOrigin = "http://localhost:3000";
let mode = "mongo-selection";
let server;
let baseUrl;

const app = createApp({
  authHandler: (_request, response) => response.status(200).end("auth"),
  frontendOrigin,
  legacyAdminEmail: "admin@example.test",
  getSession: async () => {
    if (mode === "mongo-selection") {
      const error = new Error("connect ECONNREFUSED 127.0.0.1:27017");
      error.name = "MongoServerSelectionError";
      throw error;
    }
    if (mode === "mongo-network") {
      const error = new Error("socket hang up");
      error.name = "MongoNetworkError";
      throw error;
    }
    if (mode === "plain") {
      throw new Error("unexpected internal detail");
    }
    return null;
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

describe("deployment error handling", () => {
  it("maps MongoDB connectivity failures to a controlled generic 503 with Retry-After", async () => {
    for (const nextMode of ["mongo-selection", "mongo-network"]) {
      mode = nextMode;
      const response = await fetch(`${baseUrl}/api/v1/admin/session`);
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("retry-after"), "5");
      const body = await response.json();
      assert.equal(body.error.code, "SERVICE_UNAVAILABLE");
      assert.equal(body.error.message, "Service temporarily unavailable");
      assert.equal(JSON.stringify(body).includes("ECONNREFUSED"), false);
      assert.equal(JSON.stringify(body).includes("27017"), false);
    }
  });

  it("keeps unexpected internal errors as generic 500 without detail", async () => {
    mode = "plain";
    const response = await fetch(`${baseUrl}/api/v1/admin/session`);
    assert.equal(response.status, 500);
    const body = await response.json();
    assert.equal(body.error.code, "INTERNAL_ERROR");
    assert.equal(JSON.stringify(body).includes("unexpected internal detail"), false);
  });

  it("does not misclassify ordinary unauthenticated responses", async () => {
    mode = "none";
    const response = await fetch(`${baseUrl}/api/v1/admin/session`);
    assert.equal(response.status, 401);
  });
});
