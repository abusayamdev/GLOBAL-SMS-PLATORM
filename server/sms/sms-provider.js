import { randomUUID } from "node:crypto";

// Provider-independent SMS adapter boundary. The platform defaults to the
// safe mock provider so no real SMS is ever sent during development/tests.
// Real Twilio delivery is enabled only when SMS_PROVIDER=twilio AND all
// required server-side Twilio env vars are present. Credentials stay in
// server environment variables only and are never persisted in MongoDB,
// returned to the browser, or written to logs/audit events.

export const SMS_MAX_TEXT_LENGTH = 1600;

const GSM_BASIC_CHARS = new Set(
  Array.from(
    "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ ÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
  )
);
const GSM_EXTENSION_CHARS = new Set(Array.from("^{}\\[~]|€"));

export class SmsProviderError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "SmsProviderError";
    this.status = status;
    this.code = code;
  }
}

// Calculates the encoding and segment count before a message is submitted to a
// provider. GSM-7 basic chars use 1 septet, extension chars use 2; multi-part
// GSM messages fit 153 septets per segment, UCS-2 fits 67 characters.
export function analyzeSmsText(text) {
  const value = typeof text === "string" ? text : "";
  let isGsm = true;
  let septets = 0;
  for (const char of value) {
    if (GSM_BASIC_CHARS.has(char)) {
      septets += 1;
    } else if (GSM_EXTENSION_CHARS.has(char)) {
      septets += 2;
    } else {
      isGsm = false;
      break;
    }
  }
  if (isGsm) {
    return {
      encoding: "GSM-7",
      length: Array.from(value).length,
      unitCount: septets,
      segmentCount: septets <= 160 ? 1 : Math.ceil(septets / 153),
    };
  }
  const characters = Array.from(value).length;
  return {
    encoding: "UCS-2",
    length: characters,
    unitCount: characters,
    segmentCount: characters <= 70 ? 1 : Math.ceil(characters / 67),
  };
}

function safeStatus(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;
  return trimmed.slice(0, 64);
}

function safeReason(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.slice(0, 64);
}

function mapTwilioStatus(rawStatus) {
  const status = safeStatus(rawStatus);
  if (status === "delivered") return "DELIVERED";
  if (status === "failed" || status === "undelivered") return "FAILED";
  if (
    status === "queued" ||
    status === "accepted" ||
    status === "sending" ||
    status === "sent"
  ) {
    return "PROVIDER_ACCEPTED";
  }
  return "UNKNOWN";
}

export function createMockSmsProvider({
  idFactory = () => `mock_${randomUUID()}`,
  now = () => new Date(),
} = {}) {
  const provider = {
    name: "mock",
    mode: "test",
    live: false,
    simulated: true,
    isConfigured: () => true,
    describe() {
      return {
        provider: "mock",
        mode: "test",
        live: false,
        simulated: true,
        configured: true,
        missing: [],
        checks: [],
        note: "Test mode: no real SMS is sent. Sent messages are stored in MongoDB as simulated provider-accepted records.",
        checkedAt: (now() instanceof Date ? now() : new Date(now())).toISOString(),
      };
    },
    async send() {
      return {
        providerMessageId: idFactory(),
        providerStatus: "simulated-accepted",
        status: "PROVIDER_ACCEPTED",
        providerReasonCode: null,
        simulated: true,
      };
    },
  };
  return Object.freeze(provider);
}

export function createTwilioSmsProvider({
  env = process.env,
  fetchImpl = fetch,
  now = () => new Date(),
} = {}) {
  const accountSid =
    typeof env.TWILIO_ACCOUNT_SID === "string" ? env.TWILIO_ACCOUNT_SID.trim() : "";
  const authToken =
    typeof env.TWILIO_AUTH_TOKEN === "string" ? env.TWILIO_AUTH_TOKEN.trim() : "";
  const fromNumber =
    typeof env.TWILIO_FROM_NUMBER === "string" ? env.TWILIO_FROM_NUMBER.trim() : "";
  const messagingServiceSid =
    typeof env.TWILIO_MESSAGING_SERVICE_SID === "string"
      ? env.TWILIO_MESSAGING_SERVICE_SID.trim()
      : "";
  const statusCallbackUrl =
    typeof env.TWILIO_STATUS_CALLBACK_URL === "string"
      ? env.TWILIO_STATUS_CALLBACK_URL.trim()
      : "";

  const hasSender = Boolean(messagingServiceSid || fromNumber);

  function missingEnv() {
    const missing = [];
    if (!accountSid) missing.push("TWILIO_ACCOUNT_SID");
    if (!authToken) missing.push("TWILIO_AUTH_TOKEN");
    if (!hasSender) missing.push("TWILIO_FROM_NUMBER or TWILIO_MESSAGING_SERVICE_SID");
    return missing;
  }

  const provider = {
    name: "twilio",
    mode: "live",
    live: true,
    simulated: false,
    isConfigured: () => missingEnv().length === 0,
    describe() {
      const missing = missingEnv();
      return {
        provider: "twilio",
        mode: "live",
        live: true,
        simulated: false,
        configured: missing.length === 0,
        missing,
        checks: [
          {
            key: "accountSid",
            env: "TWILIO_ACCOUNT_SID",
            label: "Account SID",
            configured: Boolean(accountSid),
            optional: false,
          },
          {
            key: "authToken",
            env: "TWILIO_AUTH_TOKEN",
            label: "Auth Token",
            configured: Boolean(authToken),
            optional: false,
          },
          {
            key: "sender",
            env: "TWILIO_MESSAGING_SERVICE_SID or TWILIO_FROM_NUMBER",
            label: "Messaging Service SID or From number",
            configured: hasSender,
            optional: false,
          },
          {
            key: "statusCallback",
            env: "TWILIO_STATUS_CALLBACK_URL",
            label: "Status callback URL",
            configured: Boolean(statusCallbackUrl),
            optional: true,
          },
        ],
        note:
          missing.length === 0
            ? "Twilio is configured from server environment variables. Secret values are never shown in the browser."
            : "Twilio is selected but required server environment variables are missing. Real sending is disabled until configured.",
        checkedAt: (now() instanceof Date ? now() : new Date(now())).toISOString(),
      };
    },
    async send({ to, text }) {
      if (!provider.isConfigured()) {
        throw new SmsProviderError(
          503,
          "SMS_PROVIDER_NOT_CONFIGURED",
          "SMS provider is not configured."
        );
      }
      const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
      const form = new URLSearchParams();
      form.set("To", to);
      form.set("Body", text);
      if (messagingServiceSid) {
        form.set("MessagingServiceSid", messagingServiceSid);
      } else {
        form.set("From", fromNumber);
      }
      if (statusCallbackUrl) {
        form.set("StatusCallback", statusCallbackUrl);
      }
      const authorization = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
      let response;
      try {
        response = await fetchImpl(url, {
          method: "POST",
          headers: {
            Authorization: `Basic ${authorization}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
          signal: AbortSignal.timeout(15_000),
        });
      } catch {
        throw new SmsProviderError(
          503,
          "SMS_PROVIDER_UNAVAILABLE",
          "SMS provider is temporarily unavailable."
        );
      }
      if (!response?.ok) {
        let errorBody = null;
        try {
          errorBody = await response.json();
        } catch {
          errorBody = null;
        }
        const providerCode = Number(errorBody?.code);
        const safeMessages = {
          20003: "Twilio authentication failed. Check the server credentials.",
          21211: "The recipient phone number is not valid for SMS.",
          21606:
            "The sender number is not enabled for SMS in this Twilio account.",
          21607:
            "The sender number is not enabled for SMS in this Twilio account.",
          21608:
            "Twilio trial accounts can only send SMS to verified recipient numbers. Verify this number in the Twilio Console or upgrade the account.",
          21610:
            "This recipient has opted out or cannot receive messages from this sender.",
        };
        throw new SmsProviderError(
          503,
          "SMS_PROVIDER_REJECTED",
          safeMessages[providerCode] ??
            "The SMS provider rejected this request."
        );
      }
      let body;
      try {
        body = await response.json();
      } catch {
        throw new SmsProviderError(
          503,
          "SMS_PROVIDER_FAILED",
          "The SMS provider returned an unexpected response."
        );
      }
      if (!body || typeof body.sid !== "string" || !body.sid) {
        throw new SmsProviderError(
          503,
          "SMS_PROVIDER_FAILED",
          "The SMS provider returned an unexpected response."
        );
      }
      return {
        providerMessageId: body.sid.slice(0, 255),
        providerStatus: safeStatus(body.status),
        status: mapTwilioStatus(body.status),
        providerReasonCode: safeReason(body.error_code ?? body.status ?? null),
        simulated: false,
      };
    },
  };
  return Object.freeze(provider);
}

// Defaults safely to the mock provider unless SMS_PROVIDER is explicitly
// "twilio". Unknown values also fall back to mock so misconfiguration can never
// cause accidental real SMS delivery.
export function createSmsProvider({
  env = process.env,
  fetchImpl = fetch,
  idFactory,
  now = () => new Date(),
} = {}) {
  const mode =
    typeof env.SMS_PROVIDER === "string" ? env.SMS_PROVIDER.trim().toLowerCase() : "";
  if (mode === "twilio") {
    return createTwilioSmsProvider({ env, fetchImpl, now });
  }
  return createMockSmsProvider({ idFactory, now });
}
