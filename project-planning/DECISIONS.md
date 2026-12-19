# Architectural Decisions

Status: Decisions and approval states are recorded individually below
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
- **Approval status:** Superseded by D-013; retained as historical decision.

## D-006: Verification over assumed support
- **Decision:** No country or Sender ID is considered supported until provider evidence is recorded.
- **Reason:** Telecom availability and restrictions vary.
- **Alternatives considered:** Static global Sender ID allowlists.
- **Impact:** Manual configuration and future verification workflows.
- **Approval status:** Pending business approval.

## D-007: Better Auth MongoDB adapter
- **Decision:** Use Better Auth 1.7.31 with the official `@better-auth/mongo-adapter` 1.7.31 and the existing MongoDB Node.js driver.
- **Reason:** Explicit authentication requirement.
- **Verified facts:** MongoDB 4.2+, joins as of 1.4.0, transaction retry behavior, asynchronous index creation. [Official documentation](https://better-auth.com/docs/adapters/mongo)
- **Alternatives considered:** Custom authentication session system.
- **Impact:** The adapter uses the existing MongoDB client for transactions and manages its authentication collections/indexes. A live database connection and schema creation remain unverified.
- **Approval status:** Approved through the Phase 2 implementation request.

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

## D-012: Single-administrator authentication boundary
- **Decision:** Use Better Auth email/password authentication with public sign-up disabled, verified email required, and MongoDB-backed sessions/rate limits. Authorize protected API access only when the authenticated user has the `admin` role and matches the server-only `ADMIN_EMAIL`. Block Better Auth's HTTP admin-management routes. Route browser `/api/*` requests through a same-origin Next.js rewrite.
- **Reason:** At the time, V1 had one authorized administrator; browser route protection must not be the security boundary, and cross-site cookie behavior must not be assumed.
- **Alternatives considered:** Frontend-only route guards, public registration, and direct browser calls dependent on cross-site cookies.
- **Impact:** Frontend `API_ORIGIN` and backend `BETTER_AUTH_URL`/`FRONTEND_ORIGIN` must be configured for deployment. Secure HTTP-only, `SameSite=Lax` cookies are used, with `Secure` enabled in production. A one-time admin is provisioned using the Better Auth CLI, with no hardcoded password.
- **Approval status:** Superseded by D-013. The single-admin implementation remains the current code until a separately approved implementation replaces it.
- **Dependency record:** Added `@base-ui/react` 1.10.0, `class-variance-authority` 0.7.1, `lucide-react` 1.94.0, and `cn` 0.5.2 to the client; added `better-auth` 1.7.31, `@better-auth/mongo-adapter` 1.7.31, and `cors` 2.8.6 to the server. Versions were checked for Node 24/React 19 compatibility and installed with PNPM. PNPM updated only the separate project-local release-age metadata; no root workspace was created and no packages were removed.

## D-013: Super Admin-governed, invitation-only user access
- **Decision:** Support a Super Admin who alone can invite/manage authorized users and assign roles, including promoting eligible users to Admin. Keep public self-registration disabled. Account setup must require a valid, unexpired, unrevoked, single-use invitation. Store only a cryptographic hash of each invitation token, audit user/role/account actions, and prevent removal or demotion of the last Super Admin.
- **Reason:** Explicit clarified product and security requirement.
- **Alternatives considered:** The former single-admin/`ADMIN_EMAIL` authorization model and Better Auth Organization invitations as a direct platform-wide registration mechanism.
- **Impact:** The current role/email check and `create-admin --role admin` procedure do not provision or authorize a Super Admin and must not be used for that purpose. The target needs server-enforced role permissions, an invitation-aware account-creation flow, a separate safe Super Admin bootstrap, and persistent audit records. No invitation or user-management API is implemented. The `/signup` page is informational only; Better Auth public sign-up remains disabled.
- **Approval status:** Product/security requirements approved. Detailed implementation and provisioning design remain pending approval.
- **Evidence checked:** Current official [Better Auth Admin plugin](https://www.better-auth.com/docs/plugins/admin) documentation supports custom access-control roles. The [Organization plugin](https://www.better-auth.com/docs/plugins/organization) invitation flow is organization-scoped and acceptance requires an authenticated session matching the invited email; it is not, by itself, the required platform-wide account-registration flow.

## D-014: Four-role access-control and invitation policy
- **Decision:** Use exactly one lowercase internal role per user: `super_admin`, `admin`, `operator`, or `viewer`. Use explicit permission grants, not implicit role inheritance. `super_admin` has full platform administration, user/invitation/role/status/settings/audit management, and operational access. `admin` manages SMS operations, contacts/groups, Sender IDs, messages, and reports, but has no user, role, or Super Admin management. `operator` sends SMS, views permitted message history, and uses approved contacts/groups without editing them; it cannot manage users or settings. `viewer` has read-only dashboard and permitted report access, cannot send or modify data, and is denied message content and recipient PII by default.
- **Reason:** User-approved Phase 2.2 role and permission architecture, preserving D-013's Super Admin-only user-management boundary.
- **Invitation policy:** Public self-registration remains disabled. Invitations require a cryptographically secure token of at least 256 bits; only the token hash is stored. Bind an invitation to the invitee email and assigned role, default expiry is 48 hours and configurable, resend invalidates the previous token, and redemption is single-use and atomic. Email verification remains required. Raw tokens must never appear in logs or audit records.
- **Account security:** Only an existing `super_admin` may manage users/invitations or grant/change another user's role, including granting `super_admin`; users may not change their own role. Sensitive privilege changes require fresh authentication. Deactivation blocks future login and revokes active sessions. Protect the last active `super_admin`. Bootstrap the initial Super Admin through a secure offline procedure, never an HTTP endpoint.
- **Authorization requirements:** Enforce explicit permissions on the backend; frontend route/navigation visibility mirrors permissions but is not authorization. Do not use Better Auth's default `admin` role as the complete platform authorization model.
- **Audit and retention:** Audit invitations, role changes, account status changes, Super Admin grants/bootstrap, and other privileged actions. The initial retention target is one year, configurable and subject to legal/regulatory requirements.
- **Approval status:** APPROVED by the user on 2026-12-19 for role identifiers, permission boundaries, invitation/account-security policy, frontend/backend authorization principles, and initial audit-retention target.
- **Implementation status:** Not implemented. Phase 2.3 source review confirms custom access-control primitives and MongoDB transactions exist in pinned Better Auth 1.7.31, but the custom invitation/account-creation transaction, email verification/session lifecycle, fresh-auth enforcement, last-Super-Admin guard, and offline bootstrap still require an isolated implementation spike and tests. The endpoint paths and detailed database/transaction mechanics in related planning documents remain design-level contracts, not deployed behavior.
- **History note:** This decision was first recorded as PROPOSED in the Phase 2.2 review and was approved with the clarifications above. D-005 and D-012 remain preserved as superseded historical decisions; D-013 remains the approved Super Admin/invitation baseline.
- **Evidence checked:** Current official Better Auth [Admin plugin](https://www.better-auth.com/docs/plugins/admin), [Organization plugin](https://www.better-auth.com/docs/plugins/organization), [email/password](https://www.better-auth.com/docs/authentication/email-password), [hooks](https://www.better-auth.com/docs/concepts/hooks), and [configuration options](https://www.better-auth.com/docs/reference/options) documentation, reviewed 2026-12-19.

## D-015: Keep database-backed Better Auth sessions; no JWT plugin
- **Decision:** Use Better Auth's database-backed sessions and secure HTTP-only cookies with the existing MongoDB Native Driver adapter. Do not introduce separate custom JWT authentication or the Better Auth JWT plugin at this stage.
- **Reason:** The approved architecture specifies Better Auth sessions and the existing MongoDB integration; invitation/account status and session revocation must remain authoritative server-side.
- **Impact:** Express APIs must resolve Better Auth sessions from request cookies and authorize every request server-side. A signed Better Auth session cookie is the transport for its server-side session and does not authorize replacing it with a separate JWT design.
- **Approval status:** APPROVED by the user for Phase 2.3 on 2026-12-19.
- **Implementation status:** Existing database-backed Better Auth sessions remain in place. No JWT plugin or separate JWT authentication was added.
- **Evidence checked:** Existing `server/auth/auth.js`, `server/auth/config.js`, server manifest/lockfile and installed package metadata; official [Better Auth session management](https://better-auth.com/docs/concepts/session-management) docs and pinned [v1.7.31 source](https://github.com/better-auth/better-auth/tree/v1.7.31/packages/better-auth/src) reviewed 2026-12-19.

## D-016: Phase 2.4 atomic invitation transaction PoC status
- **Finding:** The isolated PoC harness uses the installed Better Auth 1.7.31 Admin server API for password-backed user creation and attempts to compose it with invitation consumption and audit insertion through the Mongo adapter's ambient transaction.
- **Integration mechanism:** Static source inspection shows the Mongo adapter uses `ClientSession.withTransaction()`, while the Admin `createUser` route calls `runWithTransaction`. The PoC resolves `runWithTransaction` and `getCurrentAdapter` from `@better-auth/core/context` so nested work can use the current adapter/session. These are internal, undocumented, version-coupled helpers; no stable public transaction API was found.
- **Safety boundary:** The harness is separate from production auth, retains disabled public sign-up, requires dedicated test-only connection/target variables and explicit write confirmation, and checks the writable replica-set identity before auth initialization or database writes. It performs no automatic cleanup.
- **Verification status:** **BLOCKED, not passed.** Dedicated PoC environment variables are unavailable. Syntax and fail-closed missing-config preflight passed without connecting to MongoDB; the existing backend suite passed 11/11 with `node --test`. No real transaction, rollback, concurrent redemption, or callback retry result is available.
- **Decision status:** Technical finding only; no production implementation approval. Do not mark the invitation design production-ready until real replica-set tests pass and the internal-API risk is explicitly resolved.
- **Next gate:** Run `server/tests/poc/atomic-invitation-transaction.js` only after a dedicated disposable replica-set database is explicitly configured. If the harness passes, decide whether to accept the pinned internal API risk or select a supported alternative before implementation.

