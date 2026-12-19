import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACCOUNT_BLOCKED_PATH,
  isBlockedAccountError,
} from "../src/lib/auth-errors.ts";
import {
  buildBlockedAccountMailto,
  FALLBACK_SUPPORT_EMAIL,
  getSupportEmail,
} from "../src/lib/support-contact.ts";

describe("blocked account error detection", () => {
  it("recognizes Better Auth BANNED_USER and ACCOUNT_BLOCKED errors", () => {
    assert.equal(ACCOUNT_BLOCKED_PATH, "/account-blocked");
    assert.equal(isBlockedAccountError({ code: "BANNED_USER" }), true);
    assert.equal(
      isBlockedAccountError({ body: { code: "ACCOUNT_BLOCKED" } }),
      true
    );
    assert.equal(
      isBlockedAccountError({
        status: 403,
        message: "You have been banned from this application.",
      }),
      true
    );
    assert.equal(
      isBlockedAccountError({ message: "This account is blocked" }),
      true
    );
  });

  it("does not classify invalid credentials, rate limits, or unknown errors as blocked", () => {
    for (const error of [
      null,
      undefined,
      "banned",
      { code: "INVALID_EMAIL_OR_PASSWORD", status: 401 },
      { status: 429, message: "Too many requests" },
      { code: "EMAIL_NOT_VERIFIED", message: "Email not verified" },
      { message: "Unable to sign in with those details." },
    ]) {
      assert.equal(isBlockedAccountError(error), false, String(error));
    }
  });
});

describe("support contact helpers", () => {
  it("returns a valid mailto link with encoded subject/body for the support email", () => {
    const mailto = buildBlockedAccountMailto("help@example.test");
    assert.ok(mailto.startsWith("mailto:help@example.test?subject="));
    assert.ok(mailto.includes("Account%20access%20support%20request"));
    assert.ok(mailto.includes("body="));
    assert.equal(mailto.includes(" "), false);
  });

  it("uses a fallback support email when no env value is configured", () => {
    assert.match(FALLBACK_SUPPORT_EMAIL, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    assert.match(getSupportEmail(), /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  });
});
