import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeSmsTextClient,
  formatSmsDate,
  isValidSmsRecipient,
  smsStatusLabel,
  smsStatusTone,
} from "../src/lib/sms-api.ts";

describe("SMS display and composer helpers", () => {
  it("mirrors GSM-7/UCS-2 segment calculations for the composer counter", () => {
    assert.equal(analyzeSmsTextClient("A".repeat(160)).segmentCount, 1);
    assert.equal(analyzeSmsTextClient("A".repeat(161)).segmentCount, 2);
    assert.equal(analyzeSmsTextClient("€".repeat(80)).encoding, "GSM-7");
    assert.equal(analyzeSmsTextClient("€".repeat(81)).segmentCount, 2);
    assert.deepEqual(analyzeSmsTextClient("😀".repeat(70)), {
      encoding: "UCS-2",
      length: 70,
      unitCount: 70,
      segmentCount: 1,
    });
    assert.equal(analyzeSmsTextClient("😀".repeat(71)).segmentCount, 2);
  });

  it("validates international E.164 recipient inputs and formats dates/states", () => {
    assert.equal(isValidSmsRecipient("+8801711000001"), true);
    assert.equal(isValidSmsRecipient("+880 1711-000001"), true);
    assert.equal(isValidSmsRecipient("01711000001"), false);
    assert.equal(isValidSmsRecipient("+0123456789"), false);
    assert.equal(isValidSmsRecipient("+880abc"), false);
    assert.equal(smsStatusLabel("PROVIDER_ACCEPTED"), "Provider accepted");
    assert.equal(smsStatusTone("PROVIDER_ACCEPTED"), "info");
    assert.equal(smsStatusTone("DELIVERED"), "success");
    assert.equal(smsStatusTone("FAILED"), "danger");
    assert.equal(formatSmsDate(null), "—");
    assert.equal(formatSmsDate("bad"), "—");
    assert.notEqual(formatSmsDate("2026-12-20T12:00:00.000Z"), "—");
  });
});
