import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ObjectId } from "mongodb";
import {
  createContactsService,
  ContactError,
} from "../contacts/contacts.js";

const OWNER_ID = "650000000000000000000201";
const OWNER_TWO_ID = "650000000000000000000202";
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
    if (key === "$or") {
      if (!expected.some((part) => matches(document, part))) return false;
      continue;
    }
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

  async updateMany(filter, update) {
    const targets = this.documents.filter((document) => matches(document, filter));
    for (const target of targets) Object.assign(target, update.$set ?? {});
    return { modifiedCount: targets.length };
  }

  async deleteOne(filter) {
    const index = this.documents.findIndex((document) => matches(document, filter));
    if (index < 0) return { deletedCount: 0 };
    this.documents.splice(index, 1);
    return { deletedCount: 1 };
  }
}

function makeService(initial = {}) {
  const collections = new Map();
  for (const [name, documents] of Object.entries(initial)) {
    collections.set(name, new FakeCollection(documents));
  }
  const database = {
    collection(name) {
      if (!collections.has(name)) collections.set(name, new FakeCollection());
      return collections.get(name);
    },
  };
  const service = createContactsService({ database, now: () => NOW });
  return { service, database };
}

function actor(overrides = {}) {
  return {
    id: OWNER_ID,
    email: "admin@example.test",
    role: "admin",
    ...overrides,
  };
}

describe("Contacts & Contact Groups service", () => {
  it("creates, lists, searches by owner and validates contacts with duplicates", async () => {
    const { service, database } = makeService();
    const created = await service.createContact({
      actor: actor(),
      body: {
        name: "  Alice Rahman ",
        email: "  Alice@Example.Test ",
        phone: "+880 1711-000001",
      },
      requestId: "req-contact-create",
    });
    assert.equal(created.contact.name, "Alice Rahman");
    assert.equal(created.contact.email, "alice@example.test");
    assert.equal(created.contact.phone, "+880 1711-000001");
    assert.equal(created.contact.groupId, null);
    assert.equal(created.contact.groupName, null);
    assert.equal(created.auditRecorded, true);
    const stored = await database.collection("contacts").findOne({
      email: "alice@example.test",
    });
    assert.equal(stored.ownerUserId, OWNER_ID);
    assert.equal(stored.phoneNormalized, "8801711000001");

    const list = await service.listContacts({ actor: actor() });
    assert.equal(list.summary.total, 1);
    assert.equal(list.summary.unassigned, 1);
    assert.equal(list.contacts[0].email, "alice@example.test");

    const otherList = await service.listContacts({ actor: actor({ id: OWNER_TWO_ID }) });
    assert.equal(otherList.contacts.length, 0);

    // Duplicate checks are per owner: the same email/phone is allowed for another owner.
    const otherCreated = await service.createContact({
      actor: actor({ id: OWNER_TWO_ID }),
      body: {
        name: "Alice Other Owner",
        email: "alice@example.test",
        phone: "+880 1711-000001",
      },
    });
    assert.equal(otherCreated.contact.email, "alice@example.test");

    for (const [body, code, status] of [
      [{ role: "admin" }, "INVALID_REQUEST", 400],
      [{}, "NO_CONTACT_FIELDS", 400],
      [{ name: "", email: "a@b.co", phone: "+8801711000002" }, "INVALID_CONTACT_NAME", 400],
      [{ name: "A", email: "not-an-email", phone: "+8801711000002" }, "INVALID_CONTACT_EMAIL", 400],
      [{ name: "A", email: "a@b.co", phone: "123" }, "INVALID_CONTACT_PHONE", 400],
      [{ name: "A", email: "new@example.test", phone: "+8801711000002", groupId: "bad" }, "INVALID_GROUP_ID", 400],
      [{ name: "A", email: "new@example.test", phone: "+8801711000002", groupId: new ObjectId().toString() }, "GROUP_NOT_FOUND", 404],
      [{ name: "A", email: "ALICE@example.test", phone: "+8801711000099" }, "DUPLICATE_CONTACT_EMAIL", 409],
      [{ name: "A", email: "new@example.test", phone: "+8801711000001" }, "DUPLICATE_CONTACT_PHONE", 409],
    ]) {
      await assert.rejects(
        service.createContact({ actor: actor(), body }),
        (error) =>
          error instanceof ContactError &&
          error.code === code &&
          error.status === status
      );
    }
  });

  it("maps unique-index races to safe duplicate errors", async () => {
    const { service, database } = makeService();
    database.collection("contacts").nextInsertError = {
      code: 11000,
      keyPattern: { email: 1 },
    };
    await assert.rejects(
      service.createContact({
        actor: actor(),
        body: {
          name: "Race Contact",
          email: "race@example.test",
          phone: "+8801711000005",
        },
      }),
      (error) => error.code === "DUPLICATE_CONTACT_EMAIL" && error.status === 409
    );
  });

  it("creates groups, validates names, updates partially, counts members and unassigns on delete", async () => {
    const { service, database } = makeService();
    const created = await service.createContactGroup({
      actor: actor(),
      body: { name: " Customers ", description: " VIP contacts " },
      requestId: "req-group-create",
    });
    assert.equal(created.group.name, "Customers");
    assert.equal(created.group.description, "VIP contacts");
    assert.equal(created.group.memberCount, 0);
    assert.equal(created.auditRecorded, true);

    await assert.rejects(
      service.createContactGroup({
        actor: actor(),
        body: { name: "customers", description: "Duplicate case" },
      }),
      (error) => error.code === "DUPLICATE_GROUP_NAME" && error.status === 409
    );
    for (const [body, code] of [
      [{ role: "admin" }, "INVALID_REQUEST"],
      [{}, "INVALID_GROUP_NAME"],
      [{ name: "" }, "INVALID_GROUP_NAME"],
      [{ name: "x".repeat(81) }, "INVALID_GROUP_NAME"],
      [{ name: "Leads", description: "x".repeat(301) }, "INVALID_GROUP_DESCRIPTION"],
    ]) {
      await assert.rejects(
        service.createContactGroup({ actor: actor(), body }),
        (error) => error.code === code
      );
    }

    const groupId = created.group.id;
    const contact = await service.createContact({
      actor: actor(),
      body: {
        name: "Bob",
        email: "bob@example.test",
        phone: "+8801711000003",
        groupId,
      },
    });
    assert.equal(contact.contact.groupId, groupId);
    assert.equal(contact.contact.groupName, "Customers");

    const groups = await service.listContactGroups({ actor: actor() });
    assert.equal(groups.summary.total, 1);
    assert.equal(groups.summary.membersAssigned, 1);
    assert.equal(groups.groups[0].memberCount, 1);

    const renamed = await service.updateContactGroup({
      actor: actor(),
      groupId,
      body: { name: "VIP Customers" },
      requestId: "req-group-update",
    });
    assert.equal(renamed.group.name, "VIP Customers");
    assert.equal(renamed.changed, true);
    assert.equal(renamed.group.memberCount, 1);
    const contacts = await service.listContacts({ actor: actor() });
    assert.equal(contacts.contacts[0].groupName, "VIP Customers");
    assert.equal(contacts.summary.assigned, 1);

    const noop = await service.updateContactGroup({
      actor: actor(),
      groupId,
      body: { name: "VIP Customers" },
    });
    assert.equal(noop.changed, false);
    assert.equal(noop.auditRecorded, false);

    await assert.rejects(
      service.updateContactGroup({
        actor: actor({ id: OWNER_TWO_ID }),
        groupId,
        body: { description: "Not mine" },
      }),
      (error) => error.status === 404 && error.code === "GROUP_NOT_FOUND"
    );

    const deleted = await service.deleteContactGroup({
      actor: actor(),
      groupId,
      requestId: "req-group-delete",
    });
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.unassignedCount, 1);
    assert.equal(deleted.auditRecorded, true);
    assert.equal(
      await database.collection("contact_groups").findOne({ _id: new ObjectId(groupId) }),
      null
    );
    const afterContacts = await service.listContacts({ actor: actor() });
    assert.equal(afterContacts.contacts[0].groupId, null);
    assert.equal(afterContacts.contacts[0].groupName, null);
    assert.equal(afterContacts.summary.unassigned, 1);
  });

  it("updates contacts partially with uniqueness checks, scopes ownership, and verifies deletion", async () => {
    const { service, database } = makeService();
    const group = await service.createContactGroup({
      actor: actor(),
      body: { name: "Leads" },
    });
    const first = await service.createContact({
      actor: actor(),
      body: {
        name: "First Contact",
        email: "first@example.test",
        phone: "+880 1711 000011",
      },
    });
    await service.createContact({
      actor: actor(),
      body: {
        name: "Second Contact",
        email: "second@example.test",
        phone: "+8801711000012",
      },
    });
    const contactId = first.contact.id;

    const updated = await service.updateContact({
      actor: actor(),
      contactId,
      body: {
        name: "First Updated",
        phone: "+8801711000013",
        groupId: group.group.id,
      },
      requestId: "req-contact-update",
    });
    assert.equal(updated.contact.name, "First Updated");
    assert.equal(updated.contact.phone, "+8801711000013");
    assert.equal(updated.contact.groupId, group.group.id);
    assert.equal(updated.contact.groupName, "Leads");
    assert.equal(updated.changed, true);
    assert.equal(updated.auditRecorded, true);

    const movedOnly = await service.updateContact({
      actor: actor(),
      contactId,
      body: { groupId: null },
    });
    assert.equal(movedOnly.contact.groupId, null);
    assert.equal(movedOnly.changed, true);

    const noop = await service.updateContact({
      actor: actor(),
      contactId,
      body: { name: "First Updated", groupId: null },
    });
    assert.equal(noop.changed, false);
    assert.equal(noop.auditRecorded, false);

    for (const [body, code, status] of [
      [{ role: "admin" }, "INVALID_REQUEST", 400],
      [{}, "NO_CONTACT_FIELDS", 400],
      [{ email: "second@example.test" }, "DUPLICATE_CONTACT_EMAIL", 409],
      [{ phone: "+880 1711 000012" }, "DUPLICATE_CONTACT_PHONE", 409],
      [{ groupId: "not-an-id" }, "INVALID_GROUP_ID", 400],
    ]) {
      await assert.rejects(
        service.updateContact({ actor: actor(), contactId, body }),
        (error) => error.code === code && error.status === status
      );
    }

    // Other owners cannot read/update/delete this contact or use its group.
    await assert.rejects(
      service.updateContact({
        actor: actor({ id: OWNER_TWO_ID }),
        contactId,
        body: { name: "Stolen" },
      }),
      (error) => error.status === 404 && error.code === "CONTACT_NOT_FOUND"
    );
    await assert.rejects(
      service.createContact({
        actor: actor({ id: OWNER_TWO_ID }),
        body: {
          name: "Other Owner",
          email: "other@example.test",
          phone: "+8801711000014",
          groupId: group.group.id,
        },
      }),
      (error) => error.status === 404 && error.code === "GROUP_NOT_FOUND"
    );

    const deleted = await service.deleteContact({
      actor: actor(),
      contactId,
      requestId: "req-contact-delete",
    });
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.auditRecorded, true);
    assert.equal(
      await database.collection("contacts").findOne({ _id: new ObjectId(contactId) }),
      null
    );
    await assert.rejects(
      service.deleteContact({ actor: actor(), contactId }),
      (error) => error.status === 404 && error.code === "CONTACT_NOT_FOUND"
    );
    await assert.rejects(
      service.deleteContact({ actor: actor(), contactId: "bad-id" }),
      (error) => error.status === 400 && error.code === "INVALID_CONTACT_ID"
    );
  });

  it("records safe audit metadata without contact email/phone values", async () => {
    const { service, database } = makeService();
    await service.createContact({
      actor: actor(),
      body: {
        name: "Audit Check",
        email: "secret-contact@example.test",
        phone: "+8801711999999",
      },
      requestId: "req-audit",
    });
    const auditDocs = database.collection("audit_events").inserted;
    assert.equal(auditDocs[0].action, "CONTACT_CREATED");
    assert.equal(auditDocs[0].targetType, "contact");
    const serialized = JSON.stringify(auditDocs);
    assert.equal(serialized.includes("secret-contact@example.test"), false);
    assert.equal(serialized.includes("+8801711999999"), false);
    assert.equal(serialized.includes("8801711999999"), false);
  });
});
