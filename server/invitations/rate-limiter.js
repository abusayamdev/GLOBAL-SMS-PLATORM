import { createHash } from "node:crypto";

export function createInvitationRateLimiter({
  collection,
  namespace,
  limit,
  windowMs = 60_000,
  keyForRequest,
  now = Date.now,
}) {
  if (
    !collection ||
    typeof collection.createIndex !== "function" ||
    typeof collection.updateOne !== "function" ||
    typeof collection.findOne !== "function" ||
    typeof namespace !== "string" ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    !Number.isSafeInteger(windowMs) ||
    windowMs < 1 ||
    typeof keyForRequest !== "function"
  ) {
    throw new TypeError("Invalid invitation rate limiter configuration.");
  }

  let indexReady;
  const unavailableError = () => {
    const error = new Error("Invitation rate limiting is temporarily unavailable.");
    error.status = 503;
    error.code = "RATE_LIMITER_UNAVAILABLE";
    error.expose = true;
    return error;
  };
  return async (request, response, next) => {
    try {
      if (!indexReady) {
        // Mirror the repository pattern: cache the in-flight promise so
        // concurrent requests share one initialization, but reset it on
        // failure so a later request can retry after a transient error.
        indexReady = collection
          .createIndex(
            { expiresAt: 1 },
            {
              expireAfterSeconds: 0,
              name: "invitation_rate_limits_expiry",
            }
          )
          .catch((error) => {
            indexReady = undefined;
            throw error;
          });
      }
      await indexReady;

      const identity = keyForRequest(request);
      if (typeof identity !== "string" || identity.length === 0) {
        return next(unavailableError());
      }
      const currentTime = now();
      const windowStart = new Date(
        Math.floor(currentTime / windowMs) * windowMs
      );
      const expiresAt = new Date(windowStart.getTime() + windowMs * 2);
      const keyHash = createHash("sha256")
        .update(`${namespace}\0${identity}`, "utf8")
        .digest("hex");

      const update = [
          {
            $set: {
              count: {
                $cond: [
                  { $eq: ["$windowStart", { $literal: windowStart }] },
                  { $add: [{ $ifNull: ["$count", 0] }, 1] },
                  1,
                ],
              },
              windowStart: { $literal: windowStart },
              expiresAt: { $literal: expiresAt },
            },
          },
        ];
      try {
        await collection.updateOne({ _id: keyHash }, update, { upsert: true });
      } catch (error) {
        if (error?.code !== 11000) throw error;
        await collection.updateOne({ _id: keyHash }, update);
      }

      const current = await collection.findOne({ _id: keyHash });
      if (current?.count > limit) {
        const retryAfter = Math.max(
          1,
          Math.ceil((windowStart.getTime() + windowMs - currentTime) / 1000)
        );
        response.setHeader("Retry-After", String(retryAfter));
        response.setHeader("Cache-Control", "no-store");
        return response.status(429).json({
          error: {
            code: "RATE_LIMITED",
            message: "Too many requests. Try again later.",
            requestId: request.requestId,
          },
        });
      }
      return next();
    } catch (error) {
      return next(
        error?.expose === true ? error : unavailableError()
      );
    }
  };
}
