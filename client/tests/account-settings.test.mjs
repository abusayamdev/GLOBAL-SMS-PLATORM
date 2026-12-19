import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  describeSessionDevice,
  formatAccountDate,
} from "../src/lib/account-settings-api.ts";

describe("account settings display helpers", () => {
  it("summarizes common browser user agents into safe device labels", () => {
    assert.equal(
      describeSessionDevice(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/152.0.0.0 Safari/537.36"
      ),
      "Chrome on Windows"
    );
    assert.equal(
      describeSessionDevice(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15"
      ),
      "Safari on macOS"
    );
    assert.equal(
      describeSessionDevice(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/152.0.0.0 Safari/537.36 Edg/152.0.0.0"
      ),
      "Microsoft Edge on Windows"
    );
    assert.equal(describeSessionDevice(null), "Unknown device");
    assert.equal(describeSessionDevice("node"), "Browser on Unknown OS");
  });

  it("formats valid dates and safely handles empty or malformed values", () => {
    assert.equal(formatAccountDate(null), "—");
    assert.equal(formatAccountDate("not-a-date"), "—");
    const formatted = formatAccountDate("2026-12-20T12:00:00.000Z");
    assert.equal(typeof formatted, "string");
    assert.notEqual(formatted, "—");
    assert.equal(formatted.length > 4, true);
  });
});
