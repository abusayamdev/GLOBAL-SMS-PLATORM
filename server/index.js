import { fileURLToPath } from "node:url";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import {
  auth,
  config,
  database,
  emailVerificationAdapter,
  mongoClient,
} from "./auth/auth.js";
import { emailAdapterIsConfigured } from "./auth/email-verification.js";
import { createDatabaseReadiness } from "./auth/readiness.js";
import { createUserManagementService } from "./users/user-management.js";
import { createAccountSettingsService } from "./account/account-settings.js";
import { createContactsService } from "./contacts/contacts.js";
import { createSmsProvider } from "./sms/sms-provider.js";
import { createSmsService } from "./sms/sms-service.js";
import { createImgbbImageHost } from "./sender-ids/image-hosting.js";
import { createSenderIdService } from "./sender-ids/service.js";
import { createApp } from "./app.js";

const databaseReadiness = createDatabaseReadiness({ database });
const userManagement = createUserManagementService({ database, auth });
const accountService = createAccountSettingsService({ database, auth });
const contactsService = createContactsService({ database });
const smsService = createSmsService({
  database,
  provider: createSmsProvider(),
});
const senderIdService = createSenderIdService({
  database,
  imageHost: createImgbbImageHost(),
});

const app = createApp({
  authHandler: toNodeHandler(auth),
  getSession: (request) =>
    auth.api.getSession({ headers: fromNodeHeaders(request.headers) }),
  frontendOrigin: config.frontendOrigin,
  requireEmailVerified: emailAdapterIsConfigured(emailVerificationAdapter),
  signupReadiness: () => databaseReadiness.ensureReady(),
  userManagement,
  accountService,
  contactsService,
  smsService,
  senderIdService,
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT) || 3001;
  const server = app.listen(port, () => {
    console.log(`API listening on port ${port}`);
  });

  let shuttingDown = false;
  async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceExit = setTimeout(() => {
      process.exitCode = 1;
      process.exit();
    }, 10_000);
    forceExit.unref();
    server.close(async () => {
      try {
        await mongoClient.close();
        process.exitCode = 0;
      } catch {
        process.exitCode = 1;
      } finally {
        clearTimeout(forceExit);
      }
    });
  }

  process.once("SIGINT", () => {
    void shutdown();
  });
  process.once("SIGTERM", () => {
    void shutdown();
  });
}

export default app;
