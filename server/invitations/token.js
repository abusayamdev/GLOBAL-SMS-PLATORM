import { createHash, randomBytes } from "node:crypto";

export function createInvitationToken() {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashInvitationToken(token),
  };
}

export function hashInvitationToken(token) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isInvitationToken(token) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return false;
  }
  try {
    return Buffer.from(token, "base64url").length === 32;
  } catch {
    return false;
  }
}
