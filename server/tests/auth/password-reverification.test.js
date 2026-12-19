import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { APIError } from "better-auth/api";
import {
  isClientError,
  requirePasswordReverification,
} from "../../auth/authorization-middleware.js";

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(value) {
      this.statusCode = value;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    },
  };
}

async function runMiddleware(verifyPassword, body) {
  const middleware = requirePasswordReverification({
    verifyPassword,
    allowedBodyFields: ["currentPassword"],
  });
  const request = { body: { ...body }, requestId: "reverify-request-1" };
  const response = createResponse();
  let nextError = "not-called";
  await middleware(request, response, (error) => {
    nextError = error ?? null;
  });
  return { request, response, nextError };
}

describe("password re-verification error handling", () => {
  it("recognizes Better Auth APIError numeric statusCode, not its string status", () => {
    const badRequest = APIError.from("BAD_REQUEST", {
      message: "Invalid password",
      code: "INVALID_PASSWORD",
    });
    assert.equal(badRequest.status, "BAD_REQUEST");
    assert.equal(badRequest.statusCode, 400);
    assert.equal(isClientError(badRequest), true);
    assert.equal(isClientError({ status: 403 }), true);
    assert.equal(isClientError({ statusCode: 401 }), true);
    assert.equal(isClientError({ status: "BAD_REQUEST" }), false);
    assert.equal(isClientError({ statusCode: 503 }), false);
    assert.equal(isClientError({ status: 500 }), false);
    assert.equal(isClientError(new Error("boom")), false);
    assert.equal(isClientError(null), false);
    assert.equal(isClientError(undefined), false);
  });

  it("passes through on a correct password and strips it from the body", async () => {
    let seenPassword;
    const { request, response, nextError } = await runMiddleware(
      async (_request, password) => {
        seenPassword = password;
        return true;
      },
      { currentPassword: "correct-password" }
    );
    assert.equal(seenPassword, "correct-password");
    assert.equal(nextError, null);
    assert.equal(response.statusCode, null);
    assert.equal(Object.hasOwn(request.body, "currentPassword"), false);
  });

  it("returns 403 when the verifier reports a mismatch", async () => {
    const { response, nextError } = await runMiddleware(
      async () => false,
      { currentPassword: "wrong-password" }
    );
    assert.equal(nextError, "not-called");
    assert.equal(response.statusCode, 403);
    assert.equal(response.body.error.code, "PASSWORD_REVERIFICATION_FAILED");
  });

  it("returns 403 (not 500) when Better Auth throws BAD_REQUEST for a wrong password", async () => {
    const { response, nextError } = await runMiddleware(
      async () => {
        throw APIError.from("BAD_REQUEST", {
          message: "Invalid password",
          code: "INVALID_PASSWORD",
        });
      },
      { currentPassword: "wrong-password" }
    );
    assert.equal(nextError, "not-called");
    assert.equal(response.statusCode, 403);
    assert.equal(response.body.error.code, "PASSWORD_REVERIFICATION_FAILED");
    assert.equal(JSON.stringify(response.body).includes("wrong-password"), false);
  });

  it("returns 403 when Better Auth throws UNAUTHORIZED (no valid session)", async () => {
    const { response, nextError } = await runMiddleware(
      async () => {
        throw APIError.from("UNAUTHORIZED", {
          message: "Unauthorized",
          code: "UNAUTHORIZED",
        });
      },
      { currentPassword: "any-password-1" }
    );
    assert.equal(nextError, "not-called");
    assert.equal(response.statusCode, 403);
  });

  it("propagates unexpected internal errors instead of masking them as auth failures", async () => {
    const failure = new Error("database unavailable");
    const plain = await runMiddleware(async () => {
      throw failure;
    }, { currentPassword: "any-password-1" });
    assert.equal(plain.nextError, failure);
    assert.equal(plain.response.statusCode, null);

    const serverError = APIError.from("INTERNAL_SERVER_ERROR", {
      message: "internal detail",
      code: "INTERNAL_SERVER_ERROR",
    });
    assert.equal(serverError.statusCode, 500);
    const thrown = await runMiddleware(async () => {
      throw serverError;
    }, { currentPassword: "any-password-1" });
    assert.equal(thrown.nextError, serverError);
    assert.equal(thrown.response.statusCode, null);
  });

  it("rejects missing, empty, and over-long passwords without calling the verifier", async () => {
    let calls = 0;
    const verifyPassword = async () => {
      calls += 1;
      return true;
    };
    for (const body of [{}, { currentPassword: "" }, { currentPassword: "x".repeat(129) }]) {
      const { response, nextError } = await runMiddleware(verifyPassword, body);
      assert.equal(nextError, "not-called");
      assert.equal(response.statusCode, 400);
      assert.equal(response.body.error.code, "PASSWORD_REVERIFICATION_REQUIRED");
    }
    assert.equal(calls, 0);
  });
});
