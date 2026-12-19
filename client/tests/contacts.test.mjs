import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatContactDate } from "../src/lib/contacts-api.ts";

describe("contacts display helpers", () => {
  it("formats valid contact dates and safely handles empty or invalid values", () => {
    assert.equal(formatContactDate(null), "—");
    assert.equal(formatContactDate("not-a-date"), "—");
    const formatted = formatContactDate("2026-12-20T12:00:00.000Z");
    assert.equal(typeof formatted, "string");
    assert.notEqual(formatted, "—");
    assert.equal(formatted.length > 4, true);
  });
});
