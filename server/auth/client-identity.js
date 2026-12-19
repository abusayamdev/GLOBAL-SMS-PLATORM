import { createHash } from "node:crypto";
import { isIP } from "node:net";

// Client identity for rate limiting. Default (local development and any
// unverified topology): the socket address only — forwarding headers are
// ignored entirely, so a client cannot spoof its bucket. Express proxy
// trust is deliberately never enabled; `request.ip` is used only as a
// fallback when no socket is available (unit-test doubles) and this app
// never enables `trust proxy`, so that value is also socket-derived.
//
// Platform mode (`trustPlatformClientIp`) may only be enabled on Vercel
// after verifying on a Preview deployment that the forwarded headers carry
// the real client IP through the frontend rewrite (see
// SYSTEM_ARCHITECTURE.md). Vercel overwrites `x-forwarded-for` at its edge
// with the public client IP and exposes the same value as
// `x-vercel-forwarded-for`; the latter is preferred because a proxy in
// front of (or between) the two Vercel projects can overwrite
// `x-forwarded-for`. A present-but-malformed platform header is ambiguous
// and rejected (null), which makes the rate limiter fail closed.
function normalizeIp(value) {
  if (typeof value !== "string") return null;
  let candidate = value.trim();
  if (candidate.startsWith("::ffff:")) candidate = candidate.slice(7);
  return isIP(candidate) ? candidate.toLowerCase() : null;
}

function firstHeaderValue(headers, name) {
  const value = headers?.[name];
  if (Array.isArray(value)) return value[0];
  if (typeof value === "string") return value.split(",")[0];
  return undefined;
}

export function resolveClientIdentity(request, { trustPlatformHeaders = false } = {}) {
  const headers = request?.headers ?? {};
  if (trustPlatformHeaders) {
    for (const name of ["x-vercel-forwarded-for", "x-forwarded-for", "x-real-ip"]) {
      const raw = firstHeaderValue(headers, name);
      if (raw !== undefined) {
        return normalizeIp(raw);
      }
    }
  }
  return (
    normalizeIp(request?.socket?.remoteAddress) ??
    normalizeIp(request?.ip) ??
    null
  );
}

// Operation-specific identity for invitation endpoints: a stable digest of
// the presented token (never the raw token), so throttling follows the
// targeted invitation even behind shared NAT/proxy addresses. Requests
// without a usable token fall back to client-IP identity. The rate
// limiter hashes this value again before persistent storage.
export function resolveTokenIdentity(request, options = {}) {
  const token = request?.body?.token;
  if (typeof token === "string" && token.length > 0) {
    const digest = createHash("sha256").update(token, "utf8").digest("hex");
    return `token:${digest}`;
  }
  return resolveClientIdentity(request, options);
}

export function resolveAuthenticatedIdentity(request) {
  const id = request?.authContext?.user?.id;
  return typeof id === "string" && id.length > 0 ? id : null;
}
