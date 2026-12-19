import { ObjectId } from "mongodb";

// Owner-scoped Contacts & Contact Groups service (Phase 3 next feature).
// Every query/mutation filters by the authenticated actor's Better Auth user id
// from the server session (no client-supplied owner id). Contacts belong to one
// owner and may optionally be assigned to one of that owner's contact groups.
// Deleting a group unassigns its contacts instead of deleting contacts.
//
// Collections:
// - contacts: ownerUserId, name, email (lowercase), phone, phoneNormalized,
//   groupId (ObjectId|null), createdAt, updatedAt
// - contact_groups: ownerUserId, name, nameKey (lowercase), description,
//   createdAt, updatedAt
//
// Indexes ensure per-owner unique email/phone/group name and owner+created
// listing. Writes are verified/serialized; sensitive data is never logged or
// placed in audit metadata (audit stores names/ids/group names only).

export class ContactError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "ContactError";
    this.status = status;
    this.code = code;
    this.expose = status === 503;
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9][0-9\s().-]{5,24}$/;
const CONTACT_BODY_FIELDS = Object.freeze(["name", "email", "phone", "groupId"]);
const GROUP_BODY_FIELDS = Object.freeze(["name", "description"]);

function safeId(value) {
  return value === undefined || value === null ? "" : String(value);
}

function toIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function nowDate(now) {
  const value = now();
  return value instanceof Date ? value : new Date(value);
}

function requireOwner(actor) {
  const ownerUserId = safeId(actor?.id ?? actor?._id);
  if (!ownerUserId) {
    throw new ContactError(401, "UNAUTHENTICATED", "Authentication is required.");
  }
  return ownerUserId;
}

function requirePlainBody(body, allowedFields, code, message) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ContactError(400, code, message);
  }
  const keys = Object.keys(body);
  if (keys.some((key) => !allowedFields.includes(key))) {
    throw new ContactError(
      400,
      "INVALID_REQUEST",
      "Request body contains unsupported fields."
    );
  }
  return keys;
}

function parseId(value, code, message) {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/i.test(value)) {
    throw new ContactError(400, code, message);
  }
  return new ObjectId(value);
}

function normalizeContactName(value) {
  if (typeof value !== "string") {
    throw new ContactError(
      400,
      "INVALID_CONTACT_NAME",
      "Contact name must be 1 to 100 characters."
    );
  }
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.length > 100 ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    throw new ContactError(
      400,
      "INVALID_CONTACT_NAME",
      "Contact name must be 1 to 100 characters."
    );
  }
  return trimmed;
}

function normalizeEmail(value) {
  if (typeof value !== "string") {
    throw new ContactError(400, "INVALID_CONTACT_EMAIL", "Enter a valid email address.");
  }
  const normalized = value.trim().toLowerCase();
  if (
    normalized.length > 254 ||
    !EMAIL_PATTERN.test(normalized) ||
    /[\u0000-\u001f\u007f]/.test(normalized)
  ) {
    throw new ContactError(400, "INVALID_CONTACT_EMAIL", "Enter a valid email address.");
  }
  return normalized;
}

function normalizePhone(value) {
  if (typeof value !== "string") {
    throw new ContactError(400, "INVALID_CONTACT_PHONE", "Enter a valid phone number.");
  }
  const trimmed = value.trim();
  if (!PHONE_PATTERN.test(trimmed)) {
    throw new ContactError(400, "INVALID_CONTACT_PHONE", "Enter a valid phone number.");
  }
  const digits = trimmed.replace(/[^\d]/g, "");
  if (digits.length < 6 || digits.length > 15) {
    throw new ContactError(400, "INVALID_CONTACT_PHONE", "Enter a valid phone number.");
  }
  return { phone: trimmed, phoneNormalized: digits };
}

function normalizeGroupName(value) {
  if (typeof value !== "string") {
    throw new ContactError(
      400,
      "INVALID_GROUP_NAME",
      "Group name must be 1 to 80 characters."
    );
  }
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.length > 80 ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    throw new ContactError(
      400,
      "INVALID_GROUP_NAME",
      "Group name must be 1 to 80 characters."
    );
  }
  return trimmed;
}

function normalizeGroupDescription(value) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") {
    throw new ContactError(
      400,
      "INVALID_GROUP_DESCRIPTION",
      "Group description must be text."
    );
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) {
    throw new ContactError(
      400,
      "INVALID_GROUP_DESCRIPTION",
      "Group description contains unsupported characters."
    );
  }
  const trimmed = value.trim();
  if (trimmed.length > 300) {
    throw new ContactError(
      400,
      "INVALID_GROUP_DESCRIPTION",
      "Group description must be 300 characters or fewer."
    );
  }
  return trimmed;
}

function normalizeGroupIdInput(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/i.test(value)) {
    throw new ContactError(
      400,
      "INVALID_GROUP_ID",
      "Choose a valid contact group."
    );
  }
  return new ObjectId(value);
}

function duplicateKeyError(error) {
  if (error?.code !== 11000) return null;
  const pattern = error?.keyPattern ?? {};
  if ("email" in pattern) {
    return new ContactError(
      409,
      "DUPLICATE_CONTACT_EMAIL",
      "A contact with this email already exists."
    );
  }
  if ("phoneNormalized" in pattern) {
    return new ContactError(
      409,
      "DUPLICATE_CONTACT_PHONE",
      "A contact with this phone number already exists."
    );
  }
  if ("nameKey" in pattern) {
    return new ContactError(
      409,
      "DUPLICATE_GROUP_NAME",
      "A contact group with this name already exists."
    );
  }
  return new ContactError(409, "DUPLICATE_RECORD", "A duplicate record already exists.");
}

export function createContactsService({ database, now = () => new Date() } = {}) {
  if (!database?.collection) {
    throw new TypeError("Contacts service requires a MongoDB database instance.");
  }

  const contacts = database.collection("contacts");
  const groups = database.collection("contact_groups");
  const auditEvents = database.collection("audit_events");
  let indexesPromise = null;

  async function ensureIndexes() {
    if (indexesPromise) return indexesPromise;
    if (typeof contacts.createIndex !== "function" && typeof groups.createIndex !== "function") {
      return undefined;
    }
    const tasks = [];
    if (typeof contacts.createIndex === "function") {
      tasks.push(
        contacts.createIndex(
          { ownerUserId: 1, createdAt: -1 },
          { name: "contacts_owner_created_idx" }
        ),
        contacts.createIndex(
          { ownerUserId: 1, email: 1 },
          { name: "contacts_owner_email_uidx", unique: true }
        ),
        contacts.createIndex(
          { ownerUserId: 1, phoneNormalized: 1 },
          { name: "contacts_owner_phone_uidx", unique: true }
        ),
        contacts.createIndex(
          { ownerUserId: 1, groupId: 1 },
          { name: "contacts_owner_group_idx" }
        )
      );
    }
    if (typeof groups.createIndex === "function") {
      tasks.push(
        groups.createIndex(
          { ownerUserId: 1, createdAt: -1 },
          { name: "contact_groups_owner_created_idx" }
        ),
        groups.createIndex(
          { ownerUserId: 1, nameKey: 1 },
          { name: "contact_groups_owner_name_uidx", unique: true }
        )
      );
    }
    indexesPromise = Promise.all(tasks).catch((error) => {
      indexesPromise = null;
      throw error;
    });
    return indexesPromise;
  }

  async function recordAudit({
    actor,
    action,
    targetType,
    targetId,
    metadata,
    requestId,
  }) {
    try {
      await auditEvents.insertOne({
        actorId: safeId(actor?.id ?? actor?._id),
        actorEmail: actor?.email ?? null,
        actorRole: actor?.role ?? null,
        action,
        targetType,
        targetId: safeId(targetId),
        targetEmail: null,
        targetRole: null,
        result: "SUCCESS",
        metadata: metadata ?? {},
        requestId: requestId ?? null,
        createdAt: nowDate(now),
      });
      return true;
    } catch {
      return false;
    }
  }

  async function findContactOrThrow(ownerUserId, contactId) {
    const objectId = parseId(
      contactId,
      "INVALID_CONTACT_ID",
      "A valid contact id is required."
    );
    const contact = await contacts.findOne({ _id: objectId, ownerUserId });
    if (!contact) {
      throw new ContactError(404, "CONTACT_NOT_FOUND", "Contact not found.");
    }
    return contact;
  }

  async function findGroupOrThrow(ownerUserId, groupId) {
    const objectId = parseId(
      groupId,
      "INVALID_GROUP_ID",
      "A valid contact group id is required."
    );
    const group = await groups.findOne({ _id: objectId, ownerUserId });
    if (!group) {
      throw new ContactError(404, "GROUP_NOT_FOUND", "Contact group not found.");
    }
    return group;
  }

  async function resolveGroupForOwner(ownerUserId, groupIdInput) {
    const groupObjectId = normalizeGroupIdInput(groupIdInput);
    if (!groupObjectId) return null;
    const group = await groups.findOne({ _id: groupObjectId, ownerUserId });
    if (!group) {
      throw new ContactError(
        404,
        "GROUP_NOT_FOUND",
        "Selected contact group was not found."
      );
    }
    return groupObjectId;
  }

  function serializeContact(contact, groupById) {
    const groupId = contact.groupId ? safeId(contact.groupId) : null;
    const group = groupId ? groupById?.get(groupId) : null;
    return {
      id: safeId(contact._id),
      name: typeof contact.name === "string" ? contact.name : "",
      email: typeof contact.email === "string" ? contact.email : "",
      phone: typeof contact.phone === "string" ? contact.phone : "",
      groupId,
      groupName: group && typeof group.name === "string" ? group.name : null,
      createdAt: toIso(contact.createdAt),
      updatedAt: toIso(contact.updatedAt),
    };
  }

  function serializeGroup(group, memberCount) {
    return {
      id: safeId(group._id),
      name: typeof group.name === "string" ? group.name : "",
      description: typeof group.description === "string" ? group.description : "",
      memberCount: memberCount ?? 0,
      createdAt: toIso(group.createdAt),
      updatedAt: toIso(group.updatedAt),
    };
  }

  async function readOwnerGroupMap(ownerUserId) {
    const docs = await groups.find({ ownerUserId }).toArray();
    const byId = new Map();
    for (const doc of docs) byId.set(safeId(doc._id), doc);
    return { docs, byId };
  }

  async function listContacts({ actor }) {
    await ensureIndexes();
    const ownerUserId = requireOwner(actor);
    const [{ docs: groupDocs, byId }, contactDocs] = await Promise.all([
      readOwnerGroupMap(ownerUserId),
      contacts.find({ ownerUserId }).sort({ createdAt: -1 }).toArray(),
    ]);
    void groupDocs;
    const serialized = contactDocs.map((contact) =>
      serializeContact(contact, byId)
    );
    return {
      contacts: serialized,
      summary: {
        total: serialized.length,
        assigned: serialized.filter((contact) => contact.groupId !== null).length,
        unassigned: serialized.filter((contact) => contact.groupId === null).length,
      },
    };
  }

  async function createContact({ actor, body, requestId }) {
    await ensureIndexes();
    const ownerUserId = requireOwner(actor);
    const keys = requirePlainBody(
      body,
      CONTACT_BODY_FIELDS,
      "INVALID_REQUEST",
      "Contact payload is invalid."
    );
    if (keys.length === 0) {
      throw new ContactError(
        400,
        "NO_CONTACT_FIELDS",
        "Provide contact name, email and phone."
      );
    }
    const name = normalizeContactName(body.name);
    const email = normalizeEmail(body.email);
    const { phone, phoneNormalized } = normalizePhone(body.phone);
    const groupObjectId = keys.includes("groupId")
      ? await resolveGroupForOwner(ownerUserId, body.groupId)
      : null;

    const existingEmail = await contacts.findOne({ ownerUserId, email });
    if (existingEmail) {
      throw new ContactError(
        409,
        "DUPLICATE_CONTACT_EMAIL",
        "A contact with this email already exists."
      );
    }
    const existingPhone = await contacts.findOne({
      ownerUserId,
      phoneNormalized,
    });
    if (existingPhone) {
      throw new ContactError(
        409,
        "DUPLICATE_CONTACT_PHONE",
        "A contact with this phone number already exists."
      );
    }

    const timestamp = nowDate(now);
    const document = {
      ownerUserId,
      name,
      email,
      phone,
      phoneNormalized,
      groupId: groupObjectId,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    let result;
    try {
      result = await contacts.insertOne(document);
    } catch (error) {
      const duplicate = duplicateKeyError(error);
      if (duplicate) throw duplicate;
      throw error;
    }
    const saved = { ...document, _id: result.insertedId };
    const groupById = new Map();
    if (groupObjectId) {
      const group = await groups.findOne({ _id: groupObjectId, ownerUserId });
      if (group) groupById.set(safeId(group._id), group);
    }
    const auditRecorded = await recordAudit({
      actor,
      action: "CONTACT_CREATED",
      targetType: "contact",
      targetId: saved._id,
      metadata: {
        name,
        groupId: groupObjectId ? safeId(groupObjectId) : null,
      },
      requestId,
    });
    return {
      contact: serializeContact(saved, groupById),
      auditRecorded,
    };
  }

  async function updateContact({ actor, contactId, body, requestId }) {
    await ensureIndexes();
    const ownerUserId = requireOwner(actor);
    const keys = requirePlainBody(
      body,
      CONTACT_BODY_FIELDS,
      "INVALID_REQUEST",
      "Contact payload is invalid."
    );
    if (keys.length === 0) {
      throw new ContactError(
        400,
        "NO_CONTACT_FIELDS",
        "Provide at least one contact field to update."
      );
    }
    const target = await findContactOrThrow(ownerUserId, contactId);
    const setFields = {};
    const changedFields = [];

    if (keys.includes("name")) {
      const name = normalizeContactName(body.name);
      if (name !== target.name) {
        setFields.name = name;
        changedFields.push("name");
      }
    }
    if (keys.includes("email")) {
      const email = normalizeEmail(body.email);
      if (email !== target.email) {
        const duplicate = await contacts.findOne({
          ownerUserId,
          email,
          _id: { $ne: target._id },
        });
        if (duplicate) {
          throw new ContactError(
            409,
            "DUPLICATE_CONTACT_EMAIL",
            "A contact with this email already exists."
          );
        }
        setFields.email = email;
        changedFields.push("email");
      }
    }
    if (keys.includes("phone")) {
      const { phone, phoneNormalized } = normalizePhone(body.phone);
      if (phone !== target.phone || phoneNormalized !== target.phoneNormalized) {
        const duplicate = await contacts.findOne({
          ownerUserId,
          phoneNormalized,
          _id: { $ne: target._id },
        });
        if (duplicate) {
          throw new ContactError(
            409,
            "DUPLICATE_CONTACT_PHONE",
            "A contact with this phone number already exists."
          );
        }
        setFields.phone = phone;
        setFields.phoneNormalized = phoneNormalized;
        changedFields.push("phone");
      }
    }
    if (keys.includes("groupId")) {
      const nextGroupId = await resolveGroupForOwner(ownerUserId, body.groupId);
      const currentGroupId = target.groupId ? safeId(target.groupId) : null;
      const nextGroupIdString = nextGroupId ? safeId(nextGroupId) : null;
      if (currentGroupId !== nextGroupIdString) {
        setFields.groupId = nextGroupId;
        changedFields.push("groupId");
      }
    }

    const { docs: groupDocs, byId: groupById } = await readOwnerGroupMap(ownerUserId);
    void groupDocs;
    if (changedFields.length === 0) {
      return {
        contact: serializeContact(target, groupById),
        changed: false,
        auditRecorded: false,
      };
    }
    setFields.updatedAt = nowDate(now);
    try {
      await contacts.updateOne(
        { _id: target._id, ownerUserId },
        { $set: setFields }
      );
    } catch (error) {
      const duplicate = duplicateKeyError(error);
      if (duplicate) throw duplicate;
      throw error;
    }
    const updated = await contacts.findOne({ _id: target._id, ownerUserId });
    if (!updated) {
      throw new ContactError(
        500,
        "CONTACT_UPDATE_FAILED",
        "Contact update could not be verified."
      );
    }
    const auditRecorded = await recordAudit({
      actor,
      action: "CONTACT_UPDATED",
      targetType: "contact",
      targetId: target._id,
      metadata: { changedFields },
      requestId,
    });
    return {
      contact: serializeContact(updated, groupById),
      changed: true,
      auditRecorded,
    };
  }

  async function deleteContact({ actor, contactId, requestId }) {
    await ensureIndexes();
    const ownerUserId = requireOwner(actor);
    const target = await findContactOrThrow(ownerUserId, contactId);
    if (typeof contacts.deleteOne !== "function") {
      throw new ContactError(
        503,
        "CONTACT_DELETE_UNAVAILABLE",
        "Contact deletion is temporarily unavailable."
      );
    }
    await contacts.deleteOne({ _id: target._id, ownerUserId });
    const remaining = await contacts.findOne({ _id: target._id, ownerUserId });
    if (remaining) {
      throw new ContactError(
        500,
        "CONTACT_DELETE_FAILED",
        "Contact deletion could not be verified."
      );
    }
    const auditRecorded = await recordAudit({
      actor,
      action: "CONTACT_DELETED",
      targetType: "contact",
      targetId: target._id,
      metadata: { name: target.name ?? "" },
      requestId,
    });
    return {
      success: true,
      deleted: true,
      contactId: safeId(target._id),
      auditRecorded,
    };
  }

  async function listContactGroups({ actor }) {
    await ensureIndexes();
    const ownerUserId = requireOwner(actor);
    const [groupDocs, contactDocs] = await Promise.all([
      groups.find({ ownerUserId }).sort({ createdAt: -1 }).toArray(),
      contacts
        .find({ ownerUserId }, { projection: { groupId: 1 } })
        .toArray(),
    ]);
    const counts = new Map();
    let assigned = 0;
    for (const contact of contactDocs) {
      const key = contact.groupId ? safeId(contact.groupId) : null;
      if (!key) continue;
      assigned += 1;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const serialized = groupDocs.map((group) =>
      serializeGroup(group, counts.get(safeId(group._id)) ?? 0)
    );
    return {
      groups: serialized,
      summary: {
        total: serialized.length,
        membersAssigned: assigned,
      },
    };
  }

  async function createContactGroup({ actor, body, requestId }) {
    await ensureIndexes();
    const ownerUserId = requireOwner(actor);
    const keys = requirePlainBody(
      body,
      GROUP_BODY_FIELDS,
      "INVALID_REQUEST",
      "Contact group payload is invalid."
    );
    if (!keys.includes("name")) {
      throw new ContactError(
        400,
        "INVALID_GROUP_NAME",
        "Group name must be 1 to 80 characters."
      );
    }
    const name = normalizeGroupName(body.name);
    const description = normalizeGroupDescription(body.description);
    const nameKey = name.toLowerCase();
    const duplicate = await groups.findOne({ ownerUserId, nameKey });
    if (duplicate) {
      throw new ContactError(
        409,
        "DUPLICATE_GROUP_NAME",
        "A contact group with this name already exists."
      );
    }
    const timestamp = nowDate(now);
    const document = {
      ownerUserId,
      name,
      nameKey,
      description,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    let result;
    try {
      result = await groups.insertOne(document);
    } catch (error) {
      const duplicateError = duplicateKeyError(error);
      if (duplicateError) throw duplicateError;
      throw error;
    }
    const saved = { ...document, _id: result.insertedId };
    const auditRecorded = await recordAudit({
      actor,
      action: "CONTACT_GROUP_CREATED",
      targetType: "contact_group",
      targetId: saved._id,
      metadata: { name },
      requestId,
    });
    return {
      group: serializeGroup(saved, 0),
      auditRecorded,
    };
  }

  async function updateContactGroup({ actor, groupId, body, requestId }) {
    await ensureIndexes();
    const ownerUserId = requireOwner(actor);
    const keys = requirePlainBody(
      body,
      GROUP_BODY_FIELDS,
      "INVALID_REQUEST",
      "Contact group payload is invalid."
    );
    if (keys.length === 0) {
      throw new ContactError(
        400,
        "NO_GROUP_FIELDS",
        "Provide a group name or description to update."
      );
    }
    const target = await findGroupOrThrow(ownerUserId, groupId);
    const setFields = {};
    const changedFields = [];
    if (keys.includes("name")) {
      const name = normalizeGroupName(body.name);
      if (name !== target.name) {
        const nameKey = name.toLowerCase();
        const duplicate = await groups.findOne({
          ownerUserId,
          nameKey,
          _id: { $ne: target._id },
        });
        if (duplicate) {
          throw new ContactError(
            409,
            "DUPLICATE_GROUP_NAME",
            "A contact group with this name already exists."
          );
        }
        setFields.name = name;
        setFields.nameKey = nameKey;
        changedFields.push("name");
      }
    }
    if (keys.includes("description")) {
      const description = normalizeGroupDescription(body.description);
      if (description !== (target.description ?? "")) {
        setFields.description = description;
        changedFields.push("description");
      }
    }
    if (changedFields.length === 0) {
      const memberDocs = await contacts
        .find({ ownerUserId, groupId: target._id }, { projection: { _id: 1 } })
        .toArray();
      return {
        group: serializeGroup(target, memberDocs.length),
        changed: false,
        auditRecorded: false,
      };
    }
    setFields.updatedAt = nowDate(now);
    try {
      await groups.updateOne(
        { _id: target._id, ownerUserId },
        { $set: setFields }
      );
    } catch (error) {
      const duplicateError = duplicateKeyError(error);
      if (duplicateError) throw duplicateError;
      throw error;
    }
    const updated = await groups.findOne({ _id: target._id, ownerUserId });
    if (!updated) {
      throw new ContactError(
        500,
        "GROUP_UPDATE_FAILED",
        "Contact group update could not be verified."
      );
    }
    const memberDocs = await contacts
      .find({ ownerUserId, groupId: target._id }, { projection: { _id: 1 } })
      .toArray();
    const auditRecorded = await recordAudit({
      actor,
      action: "CONTACT_GROUP_UPDATED",
      targetType: "contact_group",
      targetId: target._id,
      metadata: { changedFields },
      requestId,
    });
    return {
      group: serializeGroup(updated, memberDocs.length),
      changed: true,
      auditRecorded,
    };
  }

  async function deleteContactGroup({ actor, groupId, requestId }) {
    await ensureIndexes();
    const ownerUserId = requireOwner(actor);
    const target = await findGroupOrThrow(ownerUserId, groupId);
    const memberDocs = await contacts
      .find({ ownerUserId, groupId: target._id }, { projection: { _id: 1 } })
      .toArray();
    if (
      typeof groups.deleteOne !== "function" ||
      typeof contacts.updateMany !== "function"
    ) {
      throw new ContactError(
        503,
        "GROUP_DELETE_UNAVAILABLE",
        "Contact group deletion is temporarily unavailable."
      );
    }
    const timestamp = nowDate(now);
    if (memberDocs.length > 0) {
      await contacts.updateMany(
        { ownerUserId, groupId: target._id },
        { $set: { groupId: null, updatedAt: timestamp } }
      );
    }
    await groups.deleteOne({ _id: target._id, ownerUserId });
    const remainingGroup = await groups.findOne({
      _id: target._id,
      ownerUserId,
    });
    if (remainingGroup) {
      throw new ContactError(
        500,
        "GROUP_DELETE_FAILED",
        "Contact group deletion could not be verified."
      );
    }
    const remainingMembers = await contacts
      .find({ ownerUserId, groupId: target._id }, { projection: { _id: 1 } })
      .toArray();
    if (remainingMembers.length > 0) {
      throw new ContactError(
        500,
        "GROUP_DELETE_FAILED",
        "Contact group members could not be unassigned."
      );
    }
    const auditRecorded = await recordAudit({
      actor,
      action: "CONTACT_GROUP_DELETED",
      targetType: "contact_group",
      targetId: target._id,
      metadata: {
        name: target.name ?? "",
        unassignedCount: memberDocs.length,
      },
      requestId,
    });
    return {
      success: true,
      deleted: true,
      groupId: safeId(target._id),
      unassignedCount: memberDocs.length,
      auditRecorded,
    };
  }

  return Object.freeze({
    listContacts,
    createContact,
    updateContact,
    deleteContact,
    listContactGroups,
    createContactGroup,
    updateContactGroup,
    deleteContactGroup,
  });
}
