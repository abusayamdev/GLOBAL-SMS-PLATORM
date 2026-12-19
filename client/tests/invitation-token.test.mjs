import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseInvitationTokenHash } from "../src/lib/invitation-token.ts";

describe("parseInvitationTokenHash", () => {
  it("returns a plain fragment token", () => {
    assert.deepEqual(parseInvitationTokenHash("#token=abcDEF123_-xyz"), {
      token: "abcDEF123_-xyz",
      malformed: false,
    });
  });

  it("decodes a percent-encoded fragment token", () => {
    assert.deepEqual(parseInvitationTokenHash("#token=a%2Db%5Fc"), {
      token: "a-b_c",
      malformed: false,
    });
  });

  it("reports malformed percent-encoding instead of throwing", () => {
    for (const hash of ["#token=%E0%A4%A", "#token=%", "#token=%zz"]) {
      assert.deepEqual(parseInvitationTokenHash(hash), {
        token: null,
        malformed: true,
      });
    }
  });

  it("reports an empty token value as malformed", () => {
    assert.deepEqual(parseInvitationTokenHash("#token="), {
      token: null,
      malformed: true,
    });
  });

  it("reports a missing token as not malformed", () => {
    for (const hash of ["", "#", "#other=value", "#tokens=abc"]) {
      assert.deepEqual(parseInvitationTokenHash(hash), {
        token: null,
        malformed: false,
      });
    }
  });
});
