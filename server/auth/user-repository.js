import { ObjectId } from "mongodb";

// Read-only access to Better Auth user records for redemption-time
// verification and recovery reconciliation. This module never writes user or
// credential records; Better Auth owns account creation.
function normalizeUser(document) {
  if (!document) return null;
  return {
    id: String(document._id),
    email:
      typeof document.email === "string" ? document.email.toLowerCase() : null,
    name: typeof document.name === "string" ? document.name : null,
    emailVerified: document.emailVerified === true,
    role: typeof document.role === "string" ? document.role : null,
    banned: document.banned === true,
    createdAt:
      document.createdAt instanceof Date
        ? document.createdAt
        : document.createdAt
          ? new Date(document.createdAt)
          : null,
  };
}

export function createUserRepository({ users } = {}) {
  if (!users || typeof users.findOne !== "function") {
    throw new TypeError("User repository requires a configured users collection.");
  }

  return Object.freeze({
    async findByEmail(email) {
      if (typeof email !== "string" || email.length === 0) return null;
      return normalizeUser(await users.findOne({ email: email.toLowerCase() }));
    },

    async findById(id) {
      if (id === null || id === undefined || id === "") return null;
      const candidates = [String(id)];
      if (/^[a-f\d]{24}$/i.test(String(id))) {
        candidates.push(new ObjectId(String(id)));
      }
      return normalizeUser(await users.findOne({ _id: { $in: candidates } }));
    },
  });
}
