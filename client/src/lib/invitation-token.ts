export type ParsedInvitationToken = {
  token: string | null;
  malformed: boolean;
};

/**
 * Parses the invitation token from a URL fragment (`#token=...`).
 * Malformed percent-encoding (which would make decodeURIComponent throw)
 * is reported as `malformed` instead of crashing the page; callers must
 * treat it as an invalid invitation and remove the fragment from the URL.
 */
export function parseInvitationTokenHash(hash: string): ParsedInvitationToken {
  if (!hash.startsWith("#token=")) {
    return { token: null, malformed: false };
  }
  const raw = hash.slice("#token=".length);
  if (!raw) {
    return { token: null, malformed: true };
  }
  try {
    const token = decodeURIComponent(raw);
    return token
      ? { token, malformed: false }
      : { token: null, malformed: true };
  } catch {
    return { token: null, malformed: true };
  }
}
