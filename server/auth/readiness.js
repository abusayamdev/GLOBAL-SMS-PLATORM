// Database index readiness gate (M-7). Better Auth's MongoDB adapter
// creates its indexes asynchronously at startup and only logs failures, so
// the presence of the unique user.email index must be verified — by
// polling listIndexes — before security-sensitive account creation is
// allowed. Invitation indexes are ensured through the existing repository
// (which already resets its initialization cache on failure) and then
// verified by inspection. Nothing is dropped or recreated here.
//
// The successful check is cached per process; a failed check resets the
// cache so the next request retries (safe across serverless cold starts
// and concurrent callers, which share the single in-flight check).
function notReadyError() {
  const error = new Error("Database indexes are not ready.");
  error.status = 503;
  error.code = "DATABASE_NOT_READY";
  error.expose = true;
  return error;
}

export function createDatabaseReadiness({
  database,
  invitationRepository,
  timeoutMs = 15_000,
  pollMs = 250,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = () => Date.now(),
} = {}) {
  if (
    !database ||
    typeof database.collection !== "function" ||
    !invitationRepository ||
    typeof invitationRepository.ensureIndexes !== "function" ||
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    !Number.isSafeInteger(pollMs) ||
    pollMs < 1
  ) {
    throw new TypeError("Database readiness requires a database and invitation repository.");
  }

  async function listIndexes(collectionName) {
    const cursor = await database.collection(collectionName).listIndexes();
    return cursor.toArray();
  }

  function hasUniqueIndex(indexes, field) {
    return indexes.some((index) => index.key?.[field] === 1 && index.unique === true);
  }

  async function check() {
    try {
      await invitationRepository.ensureIndexes();

      const deadline = now() + timeoutMs;
      for (;;) {
        const userIndexes = await listIndexes("user");
        if (hasUniqueIndex(userIndexes, "email")) break;
        if (now() >= deadline) throw notReadyError();
        await sleep(pollMs);
      }

      const invitationIndexes = await listIndexes("user_invitations");
      const activeEmailIndex = invitationIndexes.find(
        (index) => index.key?.emailNormalized === 1 && index.unique === true
      );
      const redemptionIndex = invitationIndexes.find(
        (index) => index.key?.redemptionId === 1 && index.unique === true
      );
      if (
        !hasUniqueIndex(invitationIndexes, "tokenHash") ||
        !activeEmailIndex?.partialFilterExpression ||
        !redemptionIndex?.partialFilterExpression
      ) {
        throw notReadyError();
      }

      const rateLimitIndexes = await listIndexes("invitation_rate_limits");
      if (
        !rateLimitIndexes.some(
          (index) => index.key?.expiresAt === 1 && index.expireAfterSeconds === 0
        )
      ) {
        throw notReadyError();
      }
    } catch (error) {
      if (error?.code === "DATABASE_NOT_READY") throw error;
      throw notReadyError();
    }
  }

  let readyPromise;
  function ensureReady() {
    if (!readyPromise) {
      readyPromise = check().catch((error) => {
        readyPromise = undefined;
        throw error;
      });
    }
    return readyPromise;
  }

  return Object.freeze({ ensureReady });
}
