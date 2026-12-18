# Architectural Decisions

Status: Planning — awaiting approval  
Last updated: 2026-12-19

## D-001: Fixed technology stack
- **Decision:** Use Next.js App Router/TypeScript/Tailwind/shadcn/Lucide; Express.js ES Modules/JavaScript; MongoDB Atlas/native driver; Better Auth; Vercel.
- **Reason:** Explicit project requirement.
- **Alternatives considered:** Mongoose/Prisma, Next.js-only backend, separate always-on API.
- **Impact:** Two deployable applications; provider-independent backend services.
- **Approval status:** Approved by project instructions.

## D-002: Direct synchronous single-SMS submission
- **Decision:** Submit MVP single SMS directly through the Express API.
- **Reason:** Explicit project requirement and sufficient MVP scope.
- **Alternatives considered:** Queue, worker, Redis, BullMQ.
- **Impact:** Provider latency is exposed through the send request; future async processing requires a later approved migration.
- **Approval status:** Approved by project instructions.

## D-003: Provider-independent adapter
- **Decision:** Depend on a normalized adapter contract and provider-specific implementation.
- **Reason:** SMS capabilities vary by provider and country.
- **Alternatives considered:** Country/provider logic embedded in controllers.
- **Impact:** Additional interfaces and normalized status mapping, but better maintainability.
- **Approval status:** Pending implementation approval.

## D-004: Native MongoDB only
- **Decision:** Use the native MongoDB Node.js driver and document repositories.
- **Reason:** Explicit project requirement.
- **Alternatives considered:** Mongoose, Prisma.
- **Impact:** Schema and validation are implemented in application code and MongoDB indexes.
- **Approval status:** Approved by project instructions.

## D-005: Admin-only MVP
- **Decision:** No public registration or additional roles.
- **Reason:** Explicit project requirement.
- **Alternatives considered:** General user, customer, employee, and reseller roles.
- **Impact:** Simple authorization rules and no multi-tenant boundaries.
- **Approval status:** Approved by project instructions.

## D-006: Verification over assumed support
- **Decision:** No country or Sender ID is considered supported until provider evidence is recorded.
- **Reason:** Telecom availability and restrictions vary.
- **Alternatives considered:** Static global Sender ID allowlists.
- **Impact:** Manual configuration and future verification workflows.
- **Approval status:** Pending business approval.

## D-007: Better Auth MongoDB adapter
- **Decision:** Use Better Auth's official MongoDB adapter and verify the exact package version during implementation.
- **Reason:** Explicit authentication requirement.
- **Verified facts:** MongoDB 4.2+, joins as of 1.4.0, transaction retry behavior, asynchronous index creation. [Official documentation](https://better-auth.com/docs/adapters/mongo)
- **Alternatives considered:** Custom authentication session system.
- **Impact:** Requires MongoDB transaction support for standalone/replica-set-aware operations and adapter schema configuration.
- **Approval status:** Pending package/version approval.

## D-008: Phase 10 foundation package versions
- **Decision:** Keep the scaffolded Next.js 16.5.3/React 19.3.1 foundation and the latest compatible PNPM-managed dependencies. Use Express 5.3.0 and MongoDB Node.js Driver 7.10.1 in the backend foundation.
- **Reason:** Current PNPM registry versions were checked through PNPM before installation; these versions are stable and compatible with the Node 24 runtime.
- **Alternatives considered:** Keeping the scaffold's incompatible ESLint 10 peer dependency set or adding a separate package manager.
- **Impact:** Frontend and backend now have independent package manifests and PNPM lockfiles.
- **Approval status:** Foundation implementation approved.

## D-009: Documentation reconciliation and package structure
- **Decision:** Preserve `client/`, `server/`, and `project-planning/`; keep the planning documents as the single source of truth. Do not add a root PNPM workspace or restructure package management in this phase.
- **Reason:** The existing approved structure is inspectable and functional at foundation level. A root workspace change would be architectural and requires a separate proposal.
- **Alternatives considered:** Consolidating both applications under a root workspace or moving documentation.
- **Impact:** Client and server retain separate PNPM lockfiles and package manifests until a future approved package-management proposal.
- **Approval status:** Approved by the documentation reconciliation request.

## D-010: SMS provider candidates — evaluation only
- **Decision:** Twilio is the proposed primary candidate; Vonage and Infobip are secondary candidates. No provider is selected.
- **Reason:** The platform requires an international provider with country-specific Sender ID controls, delivery callbacks, and a Node.js server integration.
- **Alternatives considered:** Vonage and Infobip remain viable candidates and must be compared for account-specific Bangladesh reach, registration, pricing, support, and route quality.
- **Impact:** Keep the core SMS domain provider-independent. Do not install an SDK, create provider accounts, enable countries, configure credentials, or send production messages until selection is approved.
- **Approval status:** Pending user approval.
- **Evidence checked:** Twilio official Bangladesh SMS guideline, Alphanumeric Sender ID documentation, Message resource, outbound status callbacks, webhook security guide, and official `twilio-node` repository. Official Vonage SMS country-specific feature and DLR guides, and Infobip sender and delivery-report documentation. References and current findings are recorded in `SYSTEM_ARCHITECTURE.md` and `BUSINESS_POLICIES.md`.
- **History note:** This evaluation-only provider status was superseded by approved decision D-011; retained to preserve the decision history.

## D-011: Twilio primary SMS provider
- **Decision:** Use Twilio Programmable Messaging API as the approved primary provider for the initial single-SMS integration. Use Twilio Messaging Services when an explicitly configured, country-appropriate sender pool and sender-selection behavior fit the destination; direct sender selection may be used where appropriate. Track asynchronous delivery through Twilio Status Callback Webhooks and verify signatures. Vonage and Infobip remain possible future providers, not active integrations.
- **Reason:** Explicit user approval following the provider evaluation.
- **Alternatives considered:** Vonage and Infobip remain future candidates; no active integration is approved for them.
- **Impact:** Implement through the provider-independent adapter boundary. Keep Twilio credentials server-side in environment variables. Do not assume country coverage, sender registration, sender approval, or a particular route. Verify current pricing, account access, country/operator rules, and sender registration before enabling any destination.
- **Approval status:** Approved for provider choice and documentation. Provider account creation, credential/webhook configuration, country enablement, package installation, and SMS implementation remain unapproved and out of scope until separately authorized.
- **Evidence checked:** Current official Twilio Programmable Messaging, Messaging Services, Bangladesh SMS guidelines, Alphanumeric Sender ID, outbound status callback, webhook security, SMS pricing, and `twilio-node` documentation. Current source links are recorded in `SYSTEM_ARCHITECTURE.md`.

