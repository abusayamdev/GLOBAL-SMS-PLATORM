import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolveAuthenticatedIdentity,
  resolveClientIdentity,
  resolveTokenIdentity,
} from "../../auth/client-identity.js";

function request({ headers = {}, socket, ip, body } = {}) {
  return {
    headers,
    socket: socket === undefined ? { remoteAddress: "203.0.113.10" } : socket,
    ip,
    body,
  };
}

describe("client identity resolution", () => {
  it("uses the socket address locally and ignores spoofed forwarding headers", () => {
    const spoofed = request({
      headers: { "x-forwarded-for": "198.51.100.99", "x-vercel-forwarded-for": "198.51.100.99" },
    });
    assert.equal(resolveClientIdentity(spoofed), "203.0.113.10");
    assert.equal(
      resolveClientIdentity(spoofed, { trustPlatformHeaders: false }),
      "203.0.113.10"
    );
  });

  it("normalizes IPv4-mapped IPv6 socket addresses", () => {
    assert.equal(
      resolveClientIdentity(request({ socket: { remoteAddress: "::ffff:203.0.113.10" } })),
      "203.0.113.10"
    );
    assert.equal(
      resolveClientIdentity(request({ socket: { remoteAddress: "2001:DB8::1" } })),
      "2001:db8::1"
    );
  });

  it("uses verified platform headers only when trust is enabled", () => {
    const viaVercel = request({
      headers: { "x-vercel-forwarded-for": "198.51.100.7", "x-forwarded-for": "10.0.0.1" },
    });
    assert.equal(
      resolveClientIdentity(viaVercel, { trustPlatformHeaders: true }),
      "198.51.100.7"
    );

    const viaForwarded = request({ headers: { "x-forwarded-for": "198.51.100.8, 10.0.0.1" } });
    assert.equal(
      resolveClientIdentity(viaForwarded, { trustPlatformHeaders: true }),
      "198.51.100.8"
    );

    const viaRealIp = request({ headers: { "x-real-ip": "198.51.100.9" } });
    assert.equal(
      resolveClientIdentity(viaRealIp, { trustPlatformHeaders: true }),
      "198.51.100.9"
    );
  });

  it("rejects malformed platform headers instead of falling back silently", () => {
    for (const headers of [
      { "x-vercel-forwarded-for": "not-an-ip" },
      { "x-forwarded-for": "999.999.0.1" },
      { "x-vercel-forwarded-for": "203.0.113.10; DROP" },
    ]) {
      assert.equal(resolveClientIdentity(request({ headers }), { trustPlatformHeaders: true }), null);
    }
  });

  it("falls back to the socket when trusted mode has no platform headers", () => {
    assert.equal(
      resolveClientIdentity(request(), { trustPlatformHeaders: true }),
      "203.0.113.10"
    );
  });

  it("returns null when no usable identity metadata exists", () => {
    assert.equal(resolveClientIdentity(request({ socket: {} })), null);
    assert.equal(resolveClientIdentity(request({ socket: { remoteAddress: "garbage" } })), null);
    assert.equal(resolveClientIdentity({ headers: {} }), null);
  });

  it("falls back to request.ip only when the socket is unavailable", () => {
    assert.equal(
      resolveClientIdentity(request({ socket: null, ip: "192.0.2.55" })),
      "192.0.2.55"
    );
  });

  it("derives a stable token-digest identity without exposing the raw token", () => {
    const first = resolveTokenIdentity(request({ body: { token: "token-value-a" } }));
    const second = resolveTokenIdentity(request({ body: { token: "token-value-a" } }));
    const other = resolveTokenIdentity(request({ body: { token: "token-value-b" } }));
    assert.equal(first, second);
    assert.notEqual(first, other);
    assert.match(first, /^token:[a-f\d]{64}$/);
    assert.equal(first.includes("token-value-a"), false);
  });

  it("falls back to client identity when no token is presented", () => {
    assert.equal(resolveTokenIdentity(request({ body: {} })), "203.0.113.10");
    assert.equal(resolveTokenIdentity(request({ body: { token: "" } })), "203.0.113.10");
    assert.equal(resolveTokenIdentity(request()), "203.0.113.10");
  });

  it("uses the authenticated user identity for authenticated limits", () => {
    assert.equal(
      resolveAuthenticatedIdentity({ authContext: { user: { id: "user-1" } } }),
      "user-1"
    );
    assert.equal(resolveAuthenticatedIdentity({ authContext: { user: { id: "" } } }), null);
    assert.equal(resolveAuthenticatedIdentity({}), null);
    assert.equal(resolveAuthenticatedIdentity({ authContext: null }), null);
  });
});
