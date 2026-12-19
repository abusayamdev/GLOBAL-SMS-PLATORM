import { fileURLToPath } from "node:url";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import { auth, config, database, emailVerificationAdapter } from "./auth/auth.js";
import { emailAdapterIsConfigured } from "./auth/email-verification.js";
import { createDatabaseReadiness } from "./auth/readiness.js";
import { createApp } from "./app.js";

const databaseReadiness = createDatabaseReadiness({ database });

const app = createApp({
  authHandler: toNodeHandler(auth),
  getSession: (request) =>
    auth.api.getSession({ headers: fromNodeHeaders(request.headers) }),
  frontendOrigin: config.frontendOrigin,
  requireEmailVerified: emailAdapterIsConfigured(emailVerificationAdapter),
  signupReadiness: () => databaseReadiness.ensureReady(),
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT) || 3001;
  app.listen(port, () => {
    console.log(`API listening on port ${port}`);
  });
}

export default app;
