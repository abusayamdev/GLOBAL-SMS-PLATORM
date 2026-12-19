import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ObjectId } from "mongodb";
import {
  createSmsService,
  SmsError,
} from "../sms/sms-service.js";
import { SmsProviderError } from "../sms/sms-provider.js";

const OWNER_ID = "650000000000000000000501";
const OTHER_OWNER_ID = "650000000000000000000502";
const SENDER_ID = "650000000000000000000511";
const PENDING_SENDER_ID = "650000000000000000000512";
const OTHER_SENDER_ID = "650000000000000000000513";
const NOW = new Date("2026-12-20T12:00:00.000Z");

function comparable(value) {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "object" && typeof value.toString === "function") {
    return value.toString();
  }
  return value;
}

function matches(document, filter) {
  if (!filter) return true;
  for (const [key, expected] of Object.entries(filter)) {
    const actual = document[key];
    if (expected && typeof expected === "object" && !Array.isArray(expected)) {
      if ("$in" in expected) {
        if (!expected.$in.some((item) => comparable(actual) === comparable(item))) {
          return false;
        }
        continue;
      }
      if ("$ne" in expected) {
        if (comparable(actual) === comparable(expected.$ne)) return false;
        continue;
      }
    }
    if (comparable(actual) !== comparable(expected)) return false;
  }
  return true;
}

class FakeCollection {
  constructor(documents = []) {
    this.documents = documents.map((document) => ({ ...document }));
    this.inserted = [];
    this.nextInsertError = null;
  }
  async createIndex() {
    return "created";
  }
  find(filter = {}) {
    let rows = this.documents.filter((document) => matches(document, filter));
    const query = {
      sort(spec) {
        const [[field, direction]] = Object.entries(spec);
        rows = [...rows].sort((a, b) => {
          const left = new Date(a[field] ?? 0).getTime();
          const right = new Date(b[field] ?? 0).getTime();
          return direction < 0 ? right - left : left - right;
        });
        return query;
      },
      async toArray() {
        return rows.map((row) => ({ ...row }));
      },
    };
    return query;
  }
  async findOne(filter) {
    return this.documents.find((document) => matches(document, filter)) ?? null;
  }
  async insertOne(document) {
    if (this.nextInsertError) {
      const error = this.nextInsertError;
      this.nextInsertError = null;
      throw error;
    }
    const saved = { _id: new ObjectId(), ...document };
    this.inserted.push(saved);
    this.documents.push(saved);
    return { insertedId: saved._id };
  }
  async updateOne(filter, update) {
    const target = this.documents.find((document) => matches(document, filter));
    if (!target) return { modifiedCount: 0 };
    Object.assign(target, update.$set ?? {});
    return { modifiedCount: 1 };
  }
}

function makeService(overrides = {}) {
  const collections = new Map([
    [
      "sender_ids",
      new FakeCollection(
        overrides.senders ?? [
          {
            _id: new ObjectId(SENDER_ID),
            ownerUserId: OWNER_ID,
            name: "GLOBALSMS",
            country: "Bangladesh",
            status: "approved",
            createdAt: new Date("2026-12-19T10:00:00.000Z"),
          },
          {
            _id: new ObjectId(PENDING_SENDER_ID),
            ownerUserId: OWNER_ID,
            name: "PENDING",
            country: "Bangladesh",
            status: "pending",
          },
          {
            _id: new ObjectId(OTHER_SENDER_ID),
            ownerUserId: OTHER_OWNER_ID,
            name: "OTHERID",
            country: "India",
            status: "approved",
          },
        ]
      ),
    ],
    ["sms_messages", new FakeCollection(overrides.messages ?? [])],
    ["audit_events", new FakeCollection([])],
  ]);
  const database = {
    collection(name) {
      if (!collections.has(name)) collections.set(name, new FakeCollection());
      return collections.get(name);
    },
  };
  const calls = [];
  let configureResult = true;
  let sendError = null;
  let sendResult = {
    providerMessageId: "mock_message_1",
    providerStatus: "simulated-accepted",
    status: "PROVIDER_ACCEPTED",
    providerReasonCode: null,
    simulated: true,
  };
  const provider = {
    name: "mock",
    mode: "test",
    live: false,
    simulated: true,
    isConfigured: () => configureResult,
    describe: () => ({
      provider: "mock",
      mode: "test",
      live: false,
      simulated: true,
      configured: configureResult,
      missing: [],
      checks: [],
    }),
    async send(input) {
      calls.push(input);
      if (sendError) throw sendError;
      return sendResult;
    },
  };
  const service = createSmsService({
    database,
    provider,
    now: () => NOW,
    idFactory: () => "generated-idempotency-key",
  });
  return {
    service,
    database,
    calls,
    provider,
    setConfigured(value) {
      configureResult = value;
    },
    setSendError(error) {
      sendError = error;
    },
    setSendResult(result) {
      sendResult = result;
    },
  };
}

function actor(overrides = {}) {
  return {
    id: OWNER_ID,
    email: "admin@example.test",
    role: "admin",
    ...overrides,
  };
}

function validBody(overrides = {}) {
  return {
    recipient: "+880 1711-000001",
    senderIdId: SENDER_ID,
    text: "Hello from GLOBAL SMS",
    idempotencyKey: "idem-send-1",
    ...overrides,
  };
}

describe("SMS service", () => {
  it("sends a valid message through the provider adapter, persists lifecycle data and audits safely", async () => {
    const { service, database, calls } = makeService();
    const result = await service.sendSms({
      actor: actor(),
      body: validBody(),
      requestId: "req-sms-send",
    });
    assert.equal(result.created, true);
    assert.equal(result.message.status, "PROVIDER_ACCEPTED");
    assert.equal(result.message.provider, "mock");
    assert.equal(result.message.simulated, true);
    assert.equal(result.message.recipient, "+8801711000001");
    assert.equal(result.message.senderIdId, SENDER_ID);
    assert.equal(result.message.senderName, "GLOBALSMS");
    assert.equal(result.message.encoding, "GSM-7");
    assert.equal(result.message.segmentCount, 1);
    assert.equal(result.message.providerMessageId, "mock_message_1");
    assert.equal(result.message.providerAcceptedAt, NOW.toISOString());
    assert.equal(calls.length, 1);
    assert.equal(calls[0].to, "+8801711000001");
    assert.equal(calls[0].text, "Hello from GLOBAL SMS");
    assert.equal(calls[0].senderIdName, "GLOBALSMS");
    const stored = database.collection("sms_messages").documents[0];
    assert.equal(stored.ownerUserId, OWNER_ID);
    assert.equal(stored.idempotencyKey, "idem-send-1");
    assert.equal(stored.text, "Hello from GLOBAL SMS");
    const audits = database.collection("audit_events").inserted;
    assert.deepEqual(
      audits.map((event) => event.action),
      ["SMS_SUBMIT", "SMS_SENT"]
    );
    const serializedAudit = JSON.stringify(audits);
    assert.equal(serializedAudit.includes("Hello from GLOBAL SMS"), false);
    assert.equal(serializedAudit.includes("+8801711000001"), false);
    assert.equal(audits[1].metadata.status, "PROVIDER_ACCEPTED");
    assert.equal(audits[1].metadata.testMode, true);
  });

  it("returns the existing message on idempotency replay without calling the provider again", async () => {
    const { service, database, calls } = makeService();
    const first = await service.sendSms({
      actor: actor(),
      body: validBody(),
    });
    const replay = await service.sendSms({
      actor: actor(),
      body: validBody(),
    });
    assert.equal(replay.created, false);
    assert.equal(replay.message.id, first.message.id);
    assert.equal(calls.length, 1);
    assert.equal(database.collection("sms_messages").documents.length, 1);
    assert.equal(database.collection("audit_events").inserted.length, 2);
  });

  it("validates recipients/text/sender availability and fails closed when provider is unconfigured", async () => {
    const { service, database, calls, setConfigured } = makeService();
    for (const [body, code, status] of [
      [{ role: "admin" }, "INVALID_REQUEST", 400],
      [validBody({ recipient: "01711000001" }), "INVALID_RECIPIENT", 400],
      [validBody({ recipient: "+880abc" }), "INVALID_RECIPIENT", 400],
      [validBody({ text: "" }), "INVALID_MESSAGE_TEXT", 400],
      [validBody({ text: "x".repeat(1601) }), "INVALID_MESSAGE_TEXT", 400],
      [validBody({ text: "bad\u0000text" }), "INVALID_MESSAGE_TEXT", 400],
      [validBody({ idempotencyKey: "bad key" }), "INVALID_IDEMPOTENCY_KEY", 400],
      [validBody({ senderIdId: "bad" }), "INVALID_SENDER_ID", 400],
      [validBody({ senderIdId: PENDING_SENDER_ID }), "SENDER_ID_NOT_AVAILABLE", 400],
      [validBody({ senderIdId: OTHER_SENDER_ID }), "SENDER_ID_NOT_AVAILABLE", 400],
    ]) {
      await assert.rejects(
        service.sendSms({ actor: actor(), body }),
        (error) =>
          error instanceof SmsError &&
          error.code === code &&
          error.status === status
      );
    }
    setConfigured(false);
    await assert.rejects(
      service.sendSms({ actor: actor(), body: validBody() }),
      (error) =>
        error instanceof SmsError &&
        error.code === "SMS_PROVIDER_NOT_CONFIGURED" &&
        error.status === 503 &&
        error.expose === true
    );
    assert.equal(calls.length, 0);
    assert.equal(database.collection("sms_messages").documents.length, 0);
  });

  it("allows Super Admin to use any approved Sender ID and auto-generates a missing idempotency key", async () => {
    const { service } = makeService();
    const result = await service.sendSms({
      actor: actor({ id: OTHER_OWNER_ID, role: "super_admin" }),
      body: {
        recipient: "+8801711000002",
        senderIdId: SENDER_ID,
        text: "Unicode 😀 message",
      },
    });
    assert.equal(result.created, true);
    assert.equal(result.message.encoding, "UCS-2");
    assert.equal(result.message.senderName, "GLOBALSMS");
  });

  it("records provider failures as FAILED messages and returns a safe 503 without leaking upstream details", async () => {
    const { service, database, setSendError } = makeService();
    setSendError(
      new SmsProviderError(
        503,
        "SMS_PROVIDER_REJECTED",
        "The SMS provider rejected this request."
      )
    );
    await assert.rejects(
      service.sendSms({ actor: actor(), body: validBody() }),
      (error) =>
        error instanceof SmsError &&
        error.code === "SMS_PROVIDER_FAILED" &&
        error.status === 503 &&
        error.expose === true &&
        error.message.includes("Hello") === false
    );
    const stored = database.collection("sms_messages").documents[0];
    assert.equal(stored.status, "FAILED");
    assert.equal(stored.failureCode, "SMS_PROVIDER_REJECTED");
    const audits = database.collection("audit_events").inserted;
    assert.deepEqual(
      audits.map((event) => event.action),
      ["SMS_SUBMIT", "SMS_FAILED"]
    );
    assert.equal(audits[1].result, "FAILURE");
    assert.equal(JSON.stringify(audits).includes("+8801711000001"), false);
  });

  it("lists and gets messages only for the owning actor with safe summary counts and errors", async () => {
    const { service, database, setSendResult } = makeService();
    const sent = await service.sendSms({ actor: actor(), body: validBody() });
    setSendResult({
      providerMessageId: "mock_message_2",
      providerStatus: "simulated-delivered",
      status: "DELIVERED",
      providerReasonCode: null,
      simulated: true,
    });
    await service.sendSms({
      actor: actor(),
      body: validBody({
        recipient: "+8801711000009",
        text: "Second",
        idempotencyKey: "idem-send-2",
      }),
    });
    const list = await service.listMessages({ actor: actor() });
    assert.equal(list.summary.total, 2);
    assert.equal(list.summary.accepted, 1);
    assert.equal(list.summary.delivered, 1);
    assert.equal(list.summary.failed, 0);
    assert.equal(list.summary.testMessages, 2);
    assert.equal(list.provider.name, "mock");
    assert.equal(list.provider.mode, "test");
    assert.equal(list.provider.live, false);
    assert.equal(list.provider.configured, true);
    assert.equal(
      list.messages.some((message) => message.recipient === "+8801711000009"),
      true
    );
    assert.equal(
      list.messages.some((message) => message.id === sent.message.id),
      true
    );

    const otherList = await service.listMessages({
      actor: actor({ id: OTHER_OWNER_ID }),
    });
    assert.equal(otherList.messages.length, 0);

    const detail = await service.getMessage({
      actor: actor(),
      messageId: sent.message.id,
    });
    assert.equal(detail.message.id, sent.message.id);
    await assert.rejects(
      service.getMessage({ actor: actor(), messageId: "bad-id" }),
      (error) => error.code === "INVALID_MESSAGE_ID" && error.status === 400
    );
    await assert.rejects(
      service.getMessage({ actor: actor(), messageId: "650000000000000000000999" }),
      (error) => error.code === "SMS_MESSAGE_NOT_FOUND" && error.status === 404
    );
    await assert.rejects(
      service.getMessage({
        actor: actor({ id: OTHER_OWNER_ID }),
        messageId: sent.message.id,
      }),
      (error) => error.code === "SMS_MESSAGE_NOT_FOUND" && error.status === 404
    );
    assert.equal(database.collection("sms_messages").documents.length, 2);
  });

  it("returns safe provider status from the configured adapter", () => {
    const { service } = makeService();
    const status = service.getProviderStatus();
    assert.equal(status.provider, "mock");
    assert.equal(status.mode, "test");
    assert.equal(status.configured, true);
    assert.equal(status.checks.length, 0);
  });
});
