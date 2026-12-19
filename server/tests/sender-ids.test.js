import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ObjectId } from "mongodb";
import {
  createImgbbImageHost,
  ImageHostingError,
  parseImageDataUrl,
} from "../sender-ids/image-hosting.js";
import {
  createSenderIdService,
  SenderIdError,
} from "../sender-ids/service.js";

const OWNER_ID = "650000000000000000000011";
const OTHER_ADMIN_ID = "650000000000000000000012";
const SUPER_ID = "650000000000000000000013";
const PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lK3Q6wAAAABJRU5ErkJggg==";

function matches(document, filter) {
  if (!filter) return true;
  for (const [key, expected] of Object.entries(filter)) {
    if (expected && typeof expected === "object" && "$in" in expected) {
      const actual = String(document[key]);
      if (!expected.$in.map(String).includes(actual)) return false;
      continue;
    }
    const actual = document[key];
    const a = actual && typeof actual.toString === "function" ? actual.toString() : actual;
    const b = expected && typeof expected.toString === "function" ? expected.toString() : expected;
    if (a !== b) return false;
  }
  return true;
}

class FakeCollection {
  constructor(documents = []) {
    this.documents = documents;
    this.inserted = [];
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
        return rows;
      },
    };
    return query;
  }
  async findOne(filter) {
    return this.documents.find((document) => matches(document, filter)) ?? null;
  }
  async insertOne(document) {
    const saved = { ...document, _id: new ObjectId() };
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
  async deleteOne(filter) {
    const index = this.documents.findIndex((document) => matches(document, filter));
    if (index < 0) return { deletedCount: 0 };
    this.documents.splice(index, 1);
    return { deletedCount: 1 };
  }
}

function makeService({ imageHost = { uploadDataUrl: async () => null } } = {}) {
  const database = {
    collections: new Map(),
    collection(name) {
      if (!this.collections.has(name)) {
        this.collections.set(name, new FakeCollection());
      }
      return this.collections.get(name);
    },
  };
  const now = () => new Date("2026-12-20T10:00:00.000Z");
  const service = createSenderIdService({ database, imageHost, now });
  return { service, database };
}

describe("ImgBB image hosting adapter", () => {
  it("uploads a base64 data URL and returns only safe hosted URLs", async () => {
    let received;
    const host = createImgbbImageHost({
      apiKey: "test-imgbb-key",
      fetchImpl: async (url, options) => {
        received = { url, options };
        return {
          ok: true,
          async json() {
            return {
              success: true,
              data: {
                url: "https://i.ibb.co/abc/evidence.png",
                display_url: "https://ibb.co/abc",
                thumb: { url: "https://i.ibb.co/abc/thumb.png" },
                delete_url: "https://ibb.co/secret-delete",
              },
            };
          },
        };
      },
      now: () => new Date("2026-12-20T10:00:00.000Z"),
    });
    const result = await host.uploadDataUrl(PNG_DATA_URL, { name: "GLOBALSMS" });
    assert.equal(received.url, "https://api.imgbb.com/1/upload");
    assert.equal(received.options.method, "POST");
    assert.equal(received.options.body.get("key"), "test-imgbb-key");
    assert.ok(received.options.body.get("image"));
    assert.deepEqual(result, {
      url: "https://i.ibb.co/abc/evidence.png",
      displayUrl: "https://ibb.co/abc",
      thumbUrl: "https://i.ibb.co/abc/thumb.png",
      hostedBy: "imgbb",
      uploadedAt: "2026-12-20T10:00:00.000Z",
    });
    assert.equal(JSON.stringify(result).includes("secret-delete"), false);
    assert.equal(JSON.stringify(result).includes("test-imgbb-key"), false);
  });

  it("fails closed when ImgBB is not configured, image is invalid, or upstream fails", async () => {
    const unconfigured = createImgbbImageHost({ apiKey: "" });
    await assert.rejects(
      unconfigured.uploadDataUrl(PNG_DATA_URL),
      (error) =>
        error instanceof ImageHostingError &&
        error.code === "IMAGE_HOSTING_NOT_CONFIGURED" &&
        error.status === 503 &&
        error.expose === true
    );

    const host = createImgbbImageHost({
      apiKey: "secret-key",
      fetchImpl: async () => ({
        ok: false,
        status: 500,
        async json() {
          return {};
        },
      }),
    });
    await assert.rejects(
      host.uploadDataUrl(PNG_DATA_URL),
      (error) =>
        error.code === "IMAGE_UPLOAD_FAILED" &&
        error.status === 503 &&
        error.expose === true
    );
    await assert.rejects(
      host.uploadDataUrl("data:text/plain;base64,aGVsbG8="),
      (error) => error.code === "INVALID_IMAGE"
    );
    await assert.rejects(
      host.uploadDataUrl("data:image/png;base64,aGVsbG8="),
      (error) =>
        error.code === "INVALID_IMAGE" &&
        error.message === "The selected file content does not match its image type."
    );
    await assert.rejects(host.uploadDataUrl("not-a-data-url"), (error) => error.code === "INVALID_IMAGE");
    assert.throws(
      () => parseImageDataUrl("data:image/png;base64," + "A".repeat(3_000_000)),
      (error) => error.code === "IMAGE_TOO_LARGE"
    );
  });
});

describe("Sender ID owner-scoped service", () => {
  const adminActor = { id: OWNER_ID, email: "admin@example.test", name: "Admin", role: "admin" };
  const otherAdmin = { id: OTHER_ADMIN_ID, email: "other@example.test", name: "Other", role: "admin" };
  const superActor = { id: SUPER_ID, email: "super@example.test", name: "Super Admin", role: "super_admin" };

  it("creates pending requests, validates fields, prevents duplicates, and scopes Admin lists to owner", async () => {
    const uploads = [];
    const { service, database } = makeService({
      imageHost: {
        async uploadDataUrl(dataUrl, options) {
          uploads.push({ length: dataUrl.length, options });
          return {
            url: "https://i.ibb.co/abc/evidence.png",
            displayUrl: "https://ibb.co/abc",
            thumbUrl: "https://i.ibb.co/abc/thumb.png",
            hostedBy: "imgbb",
            uploadedAt: "2026-12-20T10:00:00.000Z",
          };
        },
      },
    });
    const created = await service.createSenderId({
      actor: adminActor,
      name: " globalsms ",
      country: "Bangladesh",
      imageDataUrl: PNG_DATA_URL,
      requestId: "req-create",
    });
    assert.equal(created.senderId.name, "GLOBALSMS");
    assert.equal(created.senderId.country, "Bangladesh");
    assert.equal(created.senderId.status, "pending");
    assert.equal(created.senderId.ownerUserId, OWNER_ID);
    assert.equal(created.senderId.evidenceImage.hostedBy, "imgbb");
    assert.equal(created.senderId.evidenceImage.url, "https://i.ibb.co/abc/evidence.png");
    assert.equal(created.auditRecorded, true);
    assert.equal(uploads.length, 1);
    assert.equal(JSON.stringify(created).includes("iVBORw0KGgo"), false);
    const stored = database.collection("sender_ids").documents[0];
    assert.equal(JSON.stringify(stored).includes(PNG_DATA_URL), false);
    assert.equal(database.collection("audit_events").inserted[0].action, "SENDER_ID_REQUESTED");

    const ownList = await service.listSenderIds({ actor: adminActor });
    assert.equal(ownList.senderIds.length, 1);
    assert.equal(ownList.summary.pending, 1);
    const otherList = await service.listSenderIds({ actor: otherAdmin });
    assert.equal(otherList.senderIds.length, 0);
    const superList = await service.listSenderIds({ actor: superActor });
    assert.equal(superList.senderIds.length, 1);

    await assert.rejects(
      service.createSenderId({
        actor: adminActor,
        name: "GLOBALSMS",
        country: "Bangladesh",
      }),
      (error) => error instanceof SenderIdError && error.code === "SENDER_ID_ALREADY_EXISTS" && error.status === 409
    );
    for (const [name, country, code] of [
      ["TOOLONGNAME12", "Bangladesh", "INVALID_SENDER_NAME"],
      ["BAD!", "Bangladesh", "INVALID_SENDER_NAME"],
      ["GLOBALSMS", "", "INVALID_COUNTRY"],
      ["GLOBALSMS", "B@ngladesh", "INVALID_COUNTRY"],
    ]) {
      await assert.rejects(
        service.createSenderId({ actor: adminActor, name, country }),
        (error) => error.code === code && error.status === 400
      );
    }

    const noImage = await service.createSenderId({
      actor: adminActor,
      name: "SMSINFO",
      country: "India",
    });
    assert.equal(noImage.senderId.evidenceImage, null);
  });

  it("maps image host failures safely and reviews only pending requests as Super Admin", async () => {
    const failingImageHost = {
      async uploadDataUrl() {
        throw new ImageHostingError(503, "IMAGE_HOSTING_NOT_CONFIGURED", "Image upload is not configured.");
      },
    };
    const { service, database } = makeService({ imageHost: failingImageHost });
    await assert.rejects(
      service.createSenderId({
        actor: adminActor,
        name: "LOGO",
        country: "India",
        imageDataUrl: PNG_DATA_URL,
      }),
      (error) =>
        error instanceof SenderIdError &&
        error.code === "IMAGE_HOSTING_NOT_CONFIGURED" &&
        error.status === 503
    );
    assert.equal(database.collection("sender_ids").documents.length, 0);

    const { service: normal, database: normalDatabase } = makeService();
    const created = await normal.createSenderId({
      actor: adminActor,
      name: "ALERT",
      country: "India",
      requestId: "req-create-2",
    });
    const id = created.senderId.id;

    await assert.rejects(
      normal.reviewSenderId({ actor: adminActor, id, decision: "approve" }),
      (error) => error.code === "FORBIDDEN" && error.status === 403
    );
    await assert.rejects(
      normal.reviewSenderId({ actor: superActor, id, decision: "maybe" }),
      (error) => error.code === "INVALID_DECISION" && error.status === 400
    );
    const approved = await normal.reviewSenderId({
      actor: superActor,
      id,
      decision: "approve",
      reviewNote: "Verified",
      requestId: "req-review",
    });
    assert.equal(approved.senderId.status, "approved");
    assert.equal(approved.senderId.reviewNote, "Verified");
    assert.equal(approved.senderId.reviewedBy, SUPER_ID);
    assert.equal(approved.senderId.reviewedByEmail, "super@example.test");
    assert.equal(approved.auditRecorded, true);
    await assert.rejects(
      normal.reviewSenderId({ actor: superActor, id, decision: "reject" }),
      (error) => error.code === "SENDER_ID_ALREADY_REVIEWED" && error.status === 409
    );

    const second = await normal.createSenderId({
      actor: adminActor,
      name: "DEMOID",
      country: "India",
    });
    const rejected = await normal.reviewSenderId({
      actor: superActor,
      id: second.senderId.id,
      decision: "reject",
    });
    assert.equal(rejected.senderId.status, "rejected");
    assert.equal(rejected.senderId.reviewNote, "Rejected by Super Admin");
    assert.equal(
      normalDatabase.collection("audit_events").inserted.some((event) => event.action === "SENDER_ID_REJECTED"),
      true
    );
  });

  it("deletes records with owner/Super Admin rules and verifies removal", async () => {
    const { service, database } = makeService();
    const pending = await service.createSenderId({
      actor: adminActor,
      name: "OWNID",
      country: "Bangladesh",
    });
    await assert.rejects(
      service.deleteSenderId({ actor: otherAdmin, id: pending.senderId.id }),
      (error) => error.code === "FORBIDDEN" && error.status === 403
    );
    const deleted = await service.deleteSenderId({
      actor: adminActor,
      id: pending.senderId.id,
      requestId: "req-delete",
    });
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.auditRecorded, true);
    assert.equal(database.collection("sender_ids").documents.length, 0);
    assert.equal(database.collection("audit_events").inserted.at(-1).action, "SENDER_ID_DELETED");
    await assert.rejects(
      service.deleteSenderId({ actor: adminActor, id: pending.senderId.id }),
      (error) => error.code === "SENDER_ID_NOT_FOUND" && error.status === 404
    );

    const approved = await service.createSenderId({
      actor: adminActor,
      name: "APPROVED",
      country: "India",
    });
    await service.reviewSenderId({
      actor: superActor,
      id: approved.senderId.id,
      decision: "approve",
    });
    await assert.rejects(
      service.deleteSenderId({ actor: adminActor, id: approved.senderId.id }),
      (error) => error.code === "APPROVED_SENDER_ID_CANNOT_BE_DELETED" && error.status === 409
    );
    const superDeleted = await service.deleteSenderId({
      actor: superActor,
      id: approved.senderId.id,
    });
    assert.equal(superDeleted.deleted, true);
  });
});
