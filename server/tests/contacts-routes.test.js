import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createApp } from "../app.js";

const frontendOrigin = "http://localhost:3000";
const now = new Date();
const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
const sessions = new Map([
  [
    "session=admin",
    {
      session: { id: "session-admin", token: "token-admin", createdAt: now, expiresAt: future },
      user: {
        id: "650000000000000000000301",
        email: "admin@example.test",
        name: "Admin",
        emailVerified: true,
        role: "admin",
      },
    },
  ],
  [
    "session=super",
    {
      session: { id: "session-super", token: "token-super", createdAt: now, expiresAt: future },
      user: {
        id: "650000000000000000000302",
        email: "super@example.test",
        name: "Super Admin",
        emailVerified: true,
        role: "super_admin",
      },
    },
  ],
  [
    "session=user",
    {
      session: { id: "session-user", token: "token-user", createdAt: now, expiresAt: future },
      user: {
        id: "650000000000000000000303",
        email: "user@example.test",
        name: "User",
        emailVerified: true,
        role: "user",
      },
    },
  ],
]);

const calls = [];
let nextError = null;
const contactsService = {
  async listContacts(payload) {
    calls.push({ method: "listContacts", payload });
    if (nextError) {
      const error = nextError;
      nextError = null;
      throw error;
    }
    return { contacts: [], summary: { total: 0, assigned: 0, unassigned: 0 } };
  },
  async createContact(payload) {
    calls.push({ method: "createContact", payload });
    return { contact: { id: "contact-1", name: payload.body?.name }, auditRecorded: true };
  },
  async updateContact(payload) {
    calls.push({ method: "updateContact", payload });
    return { contact: { id: payload.contactId }, changed: true, auditRecorded: true };
  },
  async deleteContact(payload) {
    calls.push({ method: "deleteContact", payload });
    return { success: true, deleted: true, contactId: payload.contactId, auditRecorded: true };
  },
  async listContactGroups(payload) {
    calls.push({ method: "listContactGroups", payload });
    return { groups: [], summary: { total: 0, membersAssigned: 0 } };
  },
  async createContactGroup(payload) {
    calls.push({ method: "createContactGroup", payload });
    return { group: { id: "group-1", name: payload.body?.name }, auditRecorded: true };
  },
  async updateContactGroup(payload) {
    calls.push({ method: "updateContactGroup", payload });
    return { group: { id: payload.groupId }, changed: true, auditRecorded: true };
  },
  async deleteContactGroup(payload) {
    calls.push({ method: "deleteContactGroup", payload });
    return {
      success: true,
      deleted: true,
      groupId: payload.groupId,
      unassignedCount: 2,
      auditRecorded: true,
    };
  },
};

let server;
let baseUrl;
const app = createApp({
  authHandler: (_request, response) => response.status(200).end("auth"),
  getSession: async (request) => sessions.get(request.get("cookie")) ?? null,
  frontendOrigin,
  contactsService,
});

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe("Contacts & Contact Groups routes", () => {
  it("requires authentication and denies Users on every contact/group route", async () => {
    const routes = [
      ["GET", "/api/v1/admin/contacts"],
      ["POST", "/api/v1/admin/contacts"],
      ["PATCH", "/api/v1/admin/contacts/650000000000000000000401"],
      ["DELETE", "/api/v1/admin/contacts/650000000000000000000401"],
      ["GET", "/api/v1/admin/contact-groups"],
      ["POST", "/api/v1/admin/contact-groups"],
      ["PATCH", "/api/v1/admin/contact-groups/650000000000000000000402"],
      ["DELETE", "/api/v1/admin/contact-groups/650000000000000000000402"],
    ];
    for (const [method, path] of routes) {
      const unauth = await fetch(`${baseUrl}${path}`, {
        method,
        headers: method === "GET" ? undefined : { origin: frontendOrigin, "content-type": "application/json" },
        body: method === "GET" || method === "DELETE" ? undefined : "{}",
      });
      assert.equal(unauth.status, 401, `unauth ${method} ${path}`);

      const user = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          cookie: "session=user",
          ...(method === "GET" ? {} : { origin: frontendOrigin, "content-type": "application/json" }),
        },
        body: method === "GET" || method === "DELETE" ? undefined : "{}",
      });
      assert.equal(user.status, 403, `user ${method} ${path}`);
    }
    assert.equal(calls.length, 0);
  });

  it("allows Admin and Super Admin with owner context from the verified session", async () => {
    for (const [cookie, expectedId] of [
      ["session=admin", "650000000000000000000301"],
      ["session=super", "650000000000000000000302"],
    ]) {
      const list = await fetch(`${baseUrl}/api/v1/admin/contacts`, {
        headers: { cookie },
      });
      assert.equal(list.status, 200);
      assert.equal(calls.at(-1).method, "listContacts");
      assert.equal(calls.at(-1).payload.actor.id, expectedId);

      const created = await fetch(`${baseUrl}/api/v1/admin/contacts`, {
        method: "POST",
        headers: { cookie, origin: frontendOrigin, "content-type": "application/json" },
        body: JSON.stringify({
          name: "Contact One",
          email: "contact@example.test",
          phone: "+8801711000100",
        }),
      });
      assert.equal(created.status, 201);
      assert.equal(calls.at(-1).method, "createContact");
      assert.equal(calls.at(-1).payload.actor.id, expectedId);
      assert.equal(calls.at(-1).payload.body.email, "contact@example.test");
      assert.equal(typeof calls.at(-1).payload.requestId, "string");

      const updated = await fetch(
        `${baseUrl}/api/v1/admin/contacts/650000000000000000000401`,
        {
          method: "PATCH",
          headers: { cookie, origin: frontendOrigin, "content-type": "application/json" },
          body: JSON.stringify({ name: "Updated" }),
        }
      );
      assert.equal(updated.status, 200);
      assert.equal(calls.at(-1).payload.contactId, "650000000000000000000401");
      assert.deepEqual(calls.at(-1).payload.body, { name: "Updated" });

      const deleted = await fetch(
        `${baseUrl}/api/v1/admin/contacts/650000000000000000000401`,
        { method: "DELETE", headers: { cookie, origin: frontendOrigin } }
      );
      assert.equal(deleted.status, 200);
      assert.equal(calls.at(-1).method, "deleteContact");

      const groups = await fetch(`${baseUrl}/api/v1/admin/contact-groups`, {
        headers: { cookie },
      });
      assert.equal(groups.status, 200);
      assert.equal(calls.at(-1).method, "listContactGroups");
      assert.equal(calls.at(-1).payload.actor.id, expectedId);

      const groupCreated = await fetch(`${baseUrl}/api/v1/admin/contact-groups`, {
        method: "POST",
        headers: { cookie, origin: frontendOrigin, "content-type": "application/json" },
        body: JSON.stringify({ name: "Customers", description: "Main" }),
      });
      assert.equal(groupCreated.status, 201);
      assert.equal(calls.at(-1).method, "createContactGroup");
      assert.equal(calls.at(-1).payload.actor.id, expectedId);

      const groupUpdated = await fetch(
        `${baseUrl}/api/v1/admin/contact-groups/650000000000000000000402`,
        {
          method: "PATCH",
          headers: { cookie, origin: frontendOrigin, "content-type": "application/json" },
          body: JSON.stringify({ name: "Renamed" }),
        }
      );
      assert.equal(groupUpdated.status, 200);
      assert.equal(calls.at(-1).payload.groupId, "650000000000000000000402");

      const groupDeleted = await fetch(
        `${baseUrl}/api/v1/admin/contact-groups/650000000000000000000402`,
        { method: "DELETE", headers: { cookie, origin: frontendOrigin } }
      );
      assert.equal(groupDeleted.status, 200);
      assert.equal(calls.at(-1).method, "deleteContactGroup");
    }
  });

  it("requires trusted origin on mutations and exposes safe service errors", async () => {
    const before = calls.length;
    for (const [method, path] of [
      ["POST", "/api/v1/admin/contacts"],
      ["PATCH", "/api/v1/admin/contacts/650000000000000000000401"],
      ["DELETE", "/api/v1/admin/contacts/650000000000000000000401"],
      ["POST", "/api/v1/admin/contact-groups"],
      ["PATCH", "/api/v1/admin/contact-groups/650000000000000000000402"],
      ["DELETE", "/api/v1/admin/contact-groups/650000000000000000000402"],
    ]) {
      const untrusted = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          cookie: "session=admin",
          origin: "https://untrusted.example",
          "content-type": "application/json",
        },
        body: method === "DELETE" ? undefined : "{}",
      });
      assert.equal(untrusted.status, 403, `${method} ${path}`);
      assert.equal((await untrusted.json()).error.code, "ORIGIN_NOT_ALLOWED");
    }
    assert.equal(calls.length, before);

    nextError = Object.assign(new Error("Contact name must be 1 to 100 characters."), {
      status: 400,
      code: "INVALID_CONTACT_NAME",
    });
    const invalid = await fetch(`${baseUrl}/api/v1/admin/contacts`, {
      headers: { cookie: "session=admin" },
    });
    assert.equal(invalid.status, 400);
    const body = await invalid.json();
    assert.equal(body.error.code, "INVALID_CONTACT_NAME");
    assert.equal(body.error.message, "Contact name must be 1 to 100 characters.");
    assert.ok(body.error.requestId);
  });
});
