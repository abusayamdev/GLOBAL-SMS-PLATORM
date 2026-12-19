import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeSmsText,
  createMockSmsProvider,
  createSmsProvider,
  createTwilioSmsProvider,
  SmsProviderError,
} from "../sms/sms-provider.js";

const NOW = new Date("2026-12-20T12:00:00.000Z");

describe("SMS provider-independent adapter", () => {
  it("calculates GSM-7 and UCS-2 encodings and segment counts", () => {
    assert.deepEqual(analyzeSmsText("A".repeat(160)), {
      encoding: "GSM-7",
      length: 160,
      unitCount: 160,
      segmentCount: 1,
    });
    assert.equal(analyzeSmsText("A".repeat(161)).segmentCount, 2);
    assert.equal(analyzeSmsText("€".repeat(80)).segmentCount, 1);
    assert.equal(analyzeSmsText("€".repeat(81)).segmentCount, 2);
    assert.deepEqual(analyzeSmsText("😀".repeat(70)), {
      encoding: "UCS-2",
      length: 70,
      unitCount: 70,
      segmentCount: 1,
    });
    assert.equal(analyzeSmsText("😀".repeat(71)).segmentCount, 2);
  });

  it("defaults safely to the mock provider and simulates provider acceptance only", async () => {
    const mock = createMockSmsProvider({
      idFactory: () => "mock_message_1",
      now: () => NOW,
    });
    assert.equal(mock.name, "mock");
    assert.equal(mock.isConfigured(), true);
    assert.equal(mock.live, false);
    assert.equal(mock.simulated, true);
    const described = mock.describe();
    assert.equal(described.provider, "mock");
    assert.equal(described.mode, "test");
    assert.equal(described.configured, true);
    assert.equal(described.checkedAt, NOW.toISOString());
    const result = await mock.send({ to: "+8801711000001", text: "Hello" });
    assert.deepEqual(result, {
      providerMessageId: "mock_message_1",
      providerStatus: "simulated-accepted",
      status: "PROVIDER_ACCEPTED",
      providerReasonCode: null,
      simulated: true,
    });
    assert.equal(createSmsProvider({ env: {} }).name, "mock");
    assert.equal(createSmsProvider({ env: { SMS_PROVIDER: "mock" } }).name, "mock");
    assert.equal(createSmsProvider({ env: { SMS_PROVIDER: "unknown" } }).name, "mock");
    assert.equal(
      createSmsProvider({ env: { SMS_PROVIDER: "twilio" } }).name,
      "twilio"
    );
  });

  it("builds Twilio requests with server-only credentials and supports Messaging Service SID/From", async () => {
    let received;
    const provider = createTwilioSmsProvider({
      env: {
        TWILIO_ACCOUNT_SID: "AC_TEST_SID",
        TWILIO_AUTH_TOKEN: "fake-auth-token-value",
        TWILIO_MESSAGING_SERVICE_SID: "MG_TEST_SERVICE",
        TWILIO_STATUS_CALLBACK_URL: "https://api.example.test/webhooks/twilio",
      },
      fetchImpl: async (url, options) => {
        received = { url, options };
        return {
          ok: true,
          async json() {
            return { sid: "SM123", status: "queued" };
          },
        };
      },
      now: () => NOW,
    });
    assert.equal(provider.isConfigured(), true);
    const described = provider.describe();
    assert.equal(described.provider, "twilio");
    assert.equal(described.configured, true);
    assert.deepEqual(described.missing, []);
    assert.equal(described.checks.find((c) => c.key === "authToken").configured, true);
    assert.equal(JSON.stringify(described).includes("fake-auth-token-value"), false);
    assert.equal(JSON.stringify(described).includes("AC_TEST_SID"), false);

    const result = await provider.send({ to: "+8801711000001", text: "Hello" });
    assert.equal(
      received.url,
      "https://api.twilio.com/2010-04-01/Accounts/AC_TEST_SID/Messages.json"
    );
    assert.equal(received.options.method, "POST");
    assert.equal(
      received.options.headers.Authorization,
      `Basic ${Buffer.from("AC_TEST_SID:fake-auth-token-value").toString("base64")}`
    );
    assert.equal(
      received.options.headers["Content-Type"],
      "application/x-www-form-urlencoded"
    );
    const form = new URLSearchParams(received.options.body);
    assert.equal(form.get("To"), "+8801711000001");
    assert.equal(form.get("Body"), "Hello");
    assert.equal(form.get("MessagingServiceSid"), "MG_TEST_SERVICE");
    assert.equal(form.get("From"), null);
    assert.equal(
      form.get("StatusCallback"),
      "https://api.example.test/webhooks/twilio"
    );
    assert.deepEqual(result, {
      providerMessageId: "SM123",
      providerStatus: "queued",
      status: "PROVIDER_ACCEPTED",
      providerReasonCode: "queued",
      simulated: false,
    });
    assert.equal(JSON.stringify(result).includes("fake-auth-token-value"), false);

    let fromBody;
    const fromProvider = createTwilioSmsProvider({
      env: {
        TWILIO_ACCOUNT_SID: "AC_TEST_SID",
        TWILIO_AUTH_TOKEN: "fake-auth-token-value",
        TWILIO_FROM_NUMBER: "+15551234567",
      },
      fetchImpl: async (_url, options) => {
        fromBody = options.body;
        return {
          ok: true,
          async json() {
            return { sid: "SM456", status: "delivered" };
          },
        };
      },
    });
    const fromResult = await fromProvider.send({
      to: "+8801711000001",
      text: "Hi",
    });
    const fromForm = new URLSearchParams(fromBody);
    assert.equal(fromForm.get("From"), "+15551234567");
    assert.equal(fromForm.get("MessagingServiceSid"), null);
    assert.equal(fromResult.status, "DELIVERED");
  });

  it("fails closed when Twilio config is missing, upstream fails, or response is invalid", async () => {
    const unconfigured = createTwilioSmsProvider({
      env: { TWILIO_ACCOUNT_SID: "AC_TEST" },
    });
    assert.equal(unconfigured.isConfigured(), false);
    const described = unconfigured.describe();
    assert.equal(described.configured, false);
    assert.equal(
      described.missing.includes("TWILIO_AUTH_TOKEN"),
      true
    );
    assert.equal(
      described.missing.some((item) => item.includes("TWILIO_FROM_NUMBER")),
      true
    );
    await assert.rejects(
      unconfigured.send({ to: "+8801711000001", text: "Hi" }),
      (error) =>
        error instanceof SmsProviderError &&
        error.code === "SMS_PROVIDER_NOT_CONFIGURED" &&
        error.status === 503
    );

    const env = {
      TWILIO_ACCOUNT_SID: "AC_TEST",
      TWILIO_AUTH_TOKEN: "secret-token",
      TWILIO_FROM_NUMBER: "+15551234567",
    };
    const networkFail = createTwilioSmsProvider({
      env,
      fetchImpl: async () => {
        throw new Error("network down secret-token");
      },
    });
    await assert.rejects(
      networkFail.send({ to: "+8801711000001", text: "Hi" }),
      (error) =>
        error.code === "SMS_PROVIDER_UNAVAILABLE" &&
        error.status === 503 &&
        error.message.includes("secret-token") === false
    );
    const httpFail = createTwilioSmsProvider({
      env,
      fetchImpl: async () => ({
        ok: false,
        status: 401,
        async json() {
          return { message: "upstream details secret-token" };
        },
      }),
    });
    await assert.rejects(
      httpFail.send({ to: "+8801711000001", text: "Hi" }),
      (error) =>
        error.code === "SMS_PROVIDER_REJECTED" &&
        error.message.includes("secret-token") === false
    );
    const trialRejected = createTwilioSmsProvider({
      env,
      fetchImpl: async () => ({
        ok: false,
        status: 400,
        async json() {
          return {
            code: 21608,
            message: "unverified number secret-token",
          };
        },
      }),
    });
    await assert.rejects(
      trialRejected.send({ to: "+8801711000001", text: "Hi" }),
      (error) =>
        error.code === "SMS_PROVIDER_REJECTED" &&
        error.message.includes("trial accounts") &&
        error.message.includes("verified recipient numbers") &&
        error.message.includes("secret-token") === false
    );
    const invalidResponse = createTwilioSmsProvider({
      env,
      fetchImpl: async () => ({
        ok: true,
        async json() {
          return { status: "queued" };
        },
      }),
    });
    await assert.rejects(
      invalidResponse.send({ to: "+8801711000001", text: "Hi" }),
      (error) => error.code === "SMS_PROVIDER_FAILED"
    );
  });
});
