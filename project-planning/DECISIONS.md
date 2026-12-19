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
- **Impact:** The legacy `create-admin --role admin` procedure does not provision or authorize a Super Admin and must not be used for that purpose. Phase 2.5 implemented the role/permission foundation; Phase 2.6 implemented invitation management only. Invitation-aware account creation/redemption and the wider user-management APIs remain unimplemented. The `/signup` page is informational only; Better Auth public sign-up remains disabled.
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
- **Implementation status:** Role/RBAC foundation was implemented in Phase 2.5; invitation management was partially implemented in Phase 2.6. Invitation create/list/resend/revoke/validate APIs and invitation audit writes exist, but account redemption, user/role/status APIs, global audit workflows, live database behavior, and database-enforced last-Super-Admin serialization remain unimplemented or unverified.
- **History note:** This decision was first recorded as PROPOSED in the Phase 2.2 review and was approved with the clarifications above. D-005 and D-012 remain preserved as superseded historical decisions; D-013 remains the approved Super Admin/invitation baseline.
- **Evidence checked:** Current official Better Auth [Admin plugin](https://www.better-auth.com/docs/plugins/admin), [Organization plugin](https://www.better-auth.com/docs/plugins/organization), [email/password](https://www.better-auth.com/docs/authentication/email-password), [hooks](https://www.better-auth.com/docs/concepts/hooks), and [configuration options](https://www.better-auth.com/docs/reference/options) documentation, reviewed 2026-12-19.

## D-015: Keep database-backed Better Auth sessions; no JWT plugin
- **Decision:** Use Better Auth's database-backed sessions and secure HTTP-only cookies with the existing MongoDB Native Driver adapter. Do not introduce separate custom JWT authentication or the Better Auth JWT plugin at this stage.
- **Reason:** The approved architecture specifies Better Auth sessions and the existing MongoDB integration; invitation/account status and session revocation must remain authoritative server-side.
- **Impact:** Express APIs must resolve Better Auth sessions from request cookies and authorize every request server-side. A signed Better Auth session cookie is the transport for its server-side session and does not authorize replacing it with a separate JWT design.
- **Approval status:** APPROVED by the user for Phase 2.3 on 2026-12-19.
- **Implementation status:** Existing database-backed Better Auth sessions remain in place. No JWT plugin or separate JWT authentication was added.
- **Evidence checked:** Existing `server/auth/auth.js`, `server/auth/config.js`, server manifest/lockfile and installed package metadata; official [Better Auth session management](https://better-auth.com/docs/concepts/session-management) docs and pinned [v1.7.31 source](https://github.com/better-auth/better-auth/tree/v1.7.31/packages/better-auth/src) reviewed 2026-12-19.

## D-017: Phase 2.5 role authorization foundation
- **Decision:** Implement the approved four-role application authorization foundation without implementing invitations or changing the database. Keep `super_admin`, `admin`, `operator`, and `viewer` as the only scalar application roles, with an explicit allowlisted permission catalogue and deny-by-default Express middleware. Better Auth custom Admin ACL roles are configured with `viewer` as the default and `super_admin` as the only plugin admin role; `adminUserIds` is not configured. Built-in Better Auth admin HTTP routes remain blocked.
- **Permission boundaries:** Super Admin receives the complete explicit permission set. Admin receives SMS/contact/contact-group/Sender-ID operational permissions and reports, but no user, role, invitation, settings, or audit administration. Operator receives send, message metadata, approved contact/group reads, and Sender ID use. Viewer receives dashboard/report/message-metadata reads only; content and recipient PII permissions are separate and denied.
- **Legacy migration:** Keep `ADMIN_EMAIL` as a transitional restriction for the `admin` role; do not silently promote or unlock any account. Super Admin authorization uses the stored role and verified Better Auth session, not an email allowlist. The offline bootstrap requires the target account to be the verified, active legacy `admin` account and match `ADMIN_EMAIL` when that setting is present.
- **Bootstrap boundary:** `server/scripts/bootstrap-super-admin.js` is offline-only, defaults to dry-run, requires `--apply` plus explicit non-production target/host/replica-set/confirmation settings for writes, and uses MongoDB Native Driver transactions. It is not executed in this phase. Its audit and governance writes are unverified against a live database; the script is not a user-management API or invitation flow.
- **Fresh authentication:** Better Auth session freshness is limited to session creation age, configured to five minutes for this foundation. This is not a fresh password challenge. Sensitive operation middleware exists for later use, but no privileged role-change endpoint currently invokes it.
- **Verification:** The isolated backend suite passes 31/31; frontend ESLint and TypeScript checks pass; the Next.js production build passes. No database connection, bootstrap write, live session behavior, or database-level last-Super-Admin invariant is claimed. No dependency was installed and no environment file was changed.
- **Scope at Phase 2.5 completion:** Invitation APIs/redemption, account status/deactivation/session revocation, user-management UI, audit event implementation/retention, and SMS operations remained unimplemented. Phase 2.4's real MongoDB transaction PoC remains blocked; this decision does not approve invitation redemption.
- **Approval status:** Implementation performed under the user's Phase 2.5 request. No approval to begin the Invitation State Machine is implied.

## D-016: Phase 2.4 atomic invitation transaction PoC status
- **Finding:** The isolated PoC harness uses the installed Better Auth 1.7.31 Admin server API for password-backed user creation and attempts to compose it with invitation consumption and audit insertion through the Mongo adapter's ambient transaction.
- **Integration mechanism:** Static source inspection shows the Mongo adapter uses `ClientSession.withTransaction()`, while the Admin `createUser` route calls `runWithTransaction`. The PoC resolves `runWithTransaction` and `getCurrentAdapter` from `@better-auth/core/context` so nested work can use the current adapter/session. These are internal, undocumented, version-coupled helpers; no stable public transaction API was found.
- **Safety boundary:** The harness is separate from production auth, retains disabled public sign-up, requires dedicated test-only connection/target variables and explicit write confirmation, and checks the writable replica-set identity before auth initialization or database writes. It performs no automatic cleanup.
- **Verification status:** **BLOCKED, not passed.** Dedicated PoC environment variables are unavailable. Syntax and fail-closed missing-config preflight passed without connecting to MongoDB; the existing backend suite passed 11/11 with `node --test`. No real transaction, rollback, concurrent redemption, or callback retry result is available.
- **Decision status:** Technical finding only; no approval for invitation redemption or account creation. Do not mark those flows production-ready until real replica-set tests pass and the internal-API risk is explicitly resolved. Phase 2.6 management endpoints do not depend on or resolve that transaction path.
- **Next gate:** Run `server/tests/poc/atomic-invitation-transaction.js` only after a dedicated disposable replica-set database is explicitly configured. If the harness passes, decide whether to accept the pinned internal API risk or select a supported alternative before implementation.

## D-018: Phase 2.6 invitation management boundary
- **Decision:** Implement invitation creation, listing, resend, revocation, token validation, state-transition helpers, and invitation audit records using the existing MongoDB Native Driver. Keep Better Auth public sign-up disabled. Do not implement account creation or redemption in this phase.
- **Security controls:** Only an authenticated `super_admin` with `invitations.manage` may manage invitations. Creation and resend require explicit password verification using the installed Better Auth 1.7.31 server API. Generate 256-bit CSPRNG tokens, persist only SHA-256 token hashes, return a create/resend URL once to the authorized operator with `Cache-Control: no-store`, and never log or audit token/password material. Use normalized email, one scalar allowlisted role, an idempotency key, rate limits, conditional state transitions, and a single-active-invitation partial unique index.
- **Persistence boundary:** Invitation, audit, and idempotency writes are not transactionally atomic. Create/resend attempt fail-closed compensation before a one-time URL is exposed; revoke remains applied if audit insertion fails. Report safe failures and reconcile unresolved audit/compensation failures. No MongoDB transaction capability is assumed for management operations.
- **State boundary:** Implement `pending`, `redeeming`, `consumed`, `revoked`, `expired`, and `recovery_required` transitions as domain/repository helpers. Redemption/recovery HTTP APIs and account creation are explicitly excluded. A claimed invite remains unavailable until controlled recovery if a future redemption process crashes.
- **Verification:** Phase 2.6 unit/API suite passed 22/22. The real MongoDB replica-set test is guarded by dedicated disposable-database settings and was not run; no database-level concurrency, index, or audit durability claim is made. No package was installed and no existing user/database record was changed.
- **Approval status:** Phase implemented under the user's Phase 2.6 request, with approved Option A. Stop after this phase and await approval before Phase 2.7.

## D-019: Phase 2.7 gated Better Auth sign-up for invitation redemption
- **Decision:** Implement invitation redemption with Better Auth 1.7.31's documented server API `auth.api.signUpEmail`, called only by the redemption service inside an atomic invitation reservation. Relax `emailAndPassword.disableSignUp` only when the signup gate is configured; otherwise keep it `true`. Gate every account-creation path fail-closed: Express 404 for direct HTTP `POST /api/auth/sign-up/email`, documented `hooks.before` requiring the reservation AsyncLocalStorage context, and documented `databaseHooks.user.create.before` (plus session-create hook) re-validating the reserved invitation and forcing its role and safe defaults. Role/email authority comes solely from the invitation record; the Admin plugin default role is overridden by the gate hook.
- **Rejected alternatives:** `auth.api.createUser` (Admin plugin) — verified in 1.7.31 source to skip its permission checks for header-less server calls, making it a privileged trusted-code API rather than a public-invitation flow; it also lacks sign-up password-minimum enforcement and a generic duplicate response. Direct MongoDB user/credential inserts and custom hashing are prohibited. The Phase 2.4 undocumented `@better-auth/core/context` transaction composition remains unused and unverified for production.
- **Email verification:** `requireEmailVerification:true`, `autoSignIn:false`, `autoSignInAfterVerification:false`, `sendOnSignUp:false`; the redemption service dispatches verification via documented `auth.api.sendVerificationEmail` only through a configured provider adapter. No provider is configured yet: mock adapter outside production for tests only; redemption rejects 503 before reservation when unconfigured.
- **Recovery:** uncertain outcomes move `redeeming → recovery_required` (never blindly back to `pending`, never deleting accounts, never issuing sessions). A Super Admin password-reverified endpoint reconciles by proving account ownership/timing from user records, resending verification when needed, then resolving to `consumed` or `revoked` under the existing invariant. Better Auth's synthetic duplicate-user response (active when verification is required) is defeated by pre-checks and verifying the returned ID against the user collection; failure to verify becomes recovery, never success.
- **Evidence checked:** installed Better Auth 1.7.31 package source/types — `sign-up.mjs` (`disableSignUp` unconditional check, generic duplicate response, `autoSignIn`/`requireEmailVerification` session suppression, password length asserts), `dispatch.mjs` (hooks run for HTTP router and `auth.api.*`), `with-hooks.mjs` + context helpers (plugin hooks run before options databaseHooks), Admin `schema.mjs` (`role`/`banned` are `input:false`) and `admin.mjs` (default-role hook), `createUser` authorization branch, email-verification routes, and official email/password, hooks, database, and Admin documentation references from the Phase 2.7 request.
- **Verification status:** backend unit/API suite passes (see PROGRESS.md); signup-gate hooks are unit-tested directly; frontend lint/TypeScript/production build pass. No live MongoDB/replica-set redemption, Better Auth session, or provider delivery was executed, so hook behavior under the real adapter and production email delivery remain unverified implementation risks, not production claims.
- **Approval status:** Implemented under the user's Phase 2.7 request. Stop after this phase; do not start Phase 2.8 without approval.

## D-020: Phase 2.7.3 Vercel deployment foundation (entrypoint, client identity, readiness, timeouts)
- **Decision:** Deploy as two Vercel projects (Frontend root `client`, Backend root `server`) with MongoDB Atlas. Rely on current Vercel Express detection — `server/index.js` importing `express` with `export default app` and a main-module-guarded local listener; no `api/index.js`, `vercel.json`, or always-on server is introduced. Pin `engines.node: "24.x"` in both packages (Vercel new projects otherwise default to 26.x) to stay on the tested runtime.
- **Client identity:** Never enable Express `trust proxy` globally. Default rate-limit identity is the socket address; Vercel platform headers (`x-vercel-forwarded-for` preferred, then `x-forwarded-for`, then `x-real-ip`; Vercel overwrites `x-forwarded-for` at its edge) are honored only with explicit `TRUST_PLATFORM_CLIENT_IP=true`, malformed values rejected fail-closed, and only after Preview verification of the two-project rewrite chain. Invitation endpoints additionally throttle by token digest; authenticated limits key by user ID.
- **Readiness & timeouts:** Redemption/recovery verify required indexes (unique `user.email` via polling because the adapter creates indexes asynchronously and only logs failures; invitation token/active-email/redemption unique indexes; rate-limit TTL) before mutating, failing closed with 503 `DATABASE_NOT_READY`. MongoDB client timeouts are bounded (5s selection/connect/wait-queue, 10s socket) with a module-level reused client; driver failures map to generic 503 `SERVICE_UNAVAILABLE` + `Retry-After` in the Express error handler.
- **Evidence checked:** Current official Vercel Express, request-headers, and Node.js-version documentation (accessed 2026-12-19); installed Better Auth MongoDB adapter async index-creation behavior; local verification that importing `server/index.js` as a module starts no listener and exports a function, while direct execution listens and serves `/api/v1/health`.
- **Verification status:** Backend suite 114/114 including new client-identity, readiness, Mongo-timeout config, deployment 503, multi-instance limiter, and readiness-gate tests; frontend lint/TypeScript/build pass. No deployment was made: Vercel detection, rewrite header forwarding, cookie behavior through the proxy, and live index creation remain Preview-verification requirements.
- **Approval status:** Implemented under the user's Phase 2.7.3 request. Stop after this phase; do not start Phase 2.8 without approval.

## D-021: Master-plan pivot — public registration, three roles, dashboards, local-first development
- **Decision:** Supersede the invitation-only product model. Anyone may register publicly (name/email/password); the server assigns default role `user`; roles are exactly `user`/`admin`/`super_admin` with backend-enforced permissions and ownership isolation, and login redirects by server-verified role to the matching dashboard. Invitation tokens, redemption, recovery, and invitation-specific signup restrictions are deprecated and removed in the Phase 1 migration (historical implementation and decisions D-013…D-020 preserved as records). Email verification is required only when a real provider is configured and tested. Development is local-first against a dedicated Atlas development database (e.g. `global_sms_development`), separate from production; deployment and final backend hosting are deferred until local completion and explicit approval (Vercel-ready code from D-020 is retained as an option, not an assumption).
- **Supersedes:** invitation-only registration and redemption requirements in D-013/D-014 (role identifiers `operator`/`viewer` and invitation policy), the gated-signup production path in D-019 (gate code removed in migration; D-019's security analysis remains valid history), and D-020's assumption that the backend necessarily deploys on Vercel now. D-001 stack, D-004 native driver, D-007 Better Auth, D-011 Twilio-as-primary-candidate, and D-015 database sessions remain in force unless individually superseded later.
- **Migration mapping:** `operator`/`viewer` → `user`; `admin`/`super_admin` keep identifiers with redefined permissions; `ADMIN_EMAIL` legacy restriction is evaluated for removal during Phase 1 after inventory.
- **Approval status:** Approved by the user in the Master Project Architecture & Development Plan (2026-12-19). This decision authorizes planning and the Phase 1 implementation proposal only; no source code was changed under the planning task, and Phase 1 implementation requires explicit approval.

## D-022: Phase 1.2 three-role authorization and legacy role migration
- **Decision:** Reduce the active authorization model to exactly `super_admin`, `admin`, and `user` across Better Auth Admin ACL roles, backend permission catalogue/middleware, and frontend role helpers. Remove `operator` and `viewer` from active authorization (legacy accounts fail closed until migrated). Keep `user` as the public-registration and Admin-plugin default; Admin gets operational permissions without user/role/invitation/settings/audit management; Super Admin keeps the complete explicit catalogue and offline-only bootstrap.
- **ADMIN_EMAIL:** Remove the transitional email restriction from active authorization and configuration. Admin access is authorized solely by role; no role is granted or elevated by email. The offline bootstrap still reads `ADMIN_EMAIL` only as an optional target-account pin when present.
- **Migration:** Offline script `server/scripts/migrate-legacy-roles.js` maps `operator`/`viewer` → `user` only, preserving all other user fields and never deleting accounts/sessions. Dry-run by default; `--apply` requires explicit `ROLE_MIGRATION_CONFIRMATION`; dedicated non-production target/database/host/replica-set guards; refuses unknown/missing roles; idempotent conditional updates; prints safe summary and backup/rollback guidance. Fixture-tested only — not executed against any database; a live migration requires separate approval.
- **Approval status:** Implemented under the user's Phase 1.2 request. No live database migration, deployment, or commit was performed; stop and await approval before Phase 1.3.

## D-023: Final approved product permission matrix (Phase 1.2.1)
- **Decision (confirmed by the product owner):** The three active roles and permissions below are final and must be implemented exactly; no conflicting or extra permissions may be added.
- **Matrix:**
  - `user`: Dashboard and Reports viewing ALLOW (`dashboard.read`, `reports.read` only). SMS sending DENY; Contacts management DENY; Contact Groups management DENY; Sender IDs management DENY; all administrative permissions DENY. User cannot access Admin or Super Admin APIs, manage other accounts, or change their own role.
  - `admin`: Dashboard and Reports viewing ALLOW; SMS sending ALLOW; own Contacts management ALLOW; own Contact Groups management ALLOW; own Sender IDs management ALLOW; operational SMS metadata/content permissions retained. View all registered users DENY; promote/demote user roles DENY; activate/deactivate accounts DENY; manage platform settings DENY; read administrative audit logs DENY; manage invitations during legacy phase DENY; create Super Admin through public API DENY (all roles).
  - `super_admin`: all operational permissions ALLOW plus view all registered users, promote/demote user roles, activate/deactivate accounts, manage platform settings, read administrative audit logs, and manage invitations during legacy phase ALLOW. Create Super Admin through public API remains DENY for every role and is restricted to the secure offline bootstrap; last-active-Super-Admin protection remains.
- **Implementation:** Backend `ROLE_PERMISSIONS` (`server/auth/role-permissions.js`) and frontend `ROLE_PERMISSIONS`/`permissionsForRole`/`hasRolePermission` (`client/src/lib/permissions.ts`) match exactly; `user` lost the previous `messages.read` grant. Backend middleware remains the enforcement boundary (session, active status, server role, permission); frontend checks are UI visibility only and never authorization. Existing login/registration UI and dashboard routing unchanged; legacy `operator`/`viewer` remain fail-closed.
- **Approval status:** Implemented under the user's Phase 1.2.1 request. No database changes, migration, deployment, or commit; stop and await approval before Phase 1.3.

## D-024: Phase 1.3 legacy invitation system removal
- **Decision:** Remove the obsolete invitation-based registration system from active code now that public registration with server-assigned `user` role is the approved architecture. Deleted `server/invitations/` (repository, service, state machine, token helpers, routes, rate limiter, audit repository, redemption/recovery services), all invitation endpoints, invitation-only tests/PoC/integration harnesses, invitation frontend token helper, and invitation-only `user-repository`/`client-identity` modules. Simplified `server/auth/signup-gate.js` to public-registration only; removed invitation env settings (`INVITATION_EXPIRATION_HOURS`, `INVITATION_REDEMPTION_LEASE_MINUTES`, unused `TRUST_PLATFORM_CLIENT_IP`) and the legacy `invitations.manage` permission (16 active permissions remain; D-023 matrix otherwise unchanged).
- **Readiness:** `server/auth/readiness.js` now verifies only the unique `user.email` index, caches success/resets on failure, and is wired to the public sign-up route with fail-closed `503 SERVICE_UNAVAILABLE` + `Retry-After: 5` when not ready.
- **Data safety:** MongoDB invitation collections/data are NOT dropped, migrated, or modified; they remain untouched legacy records for a separately approved cleanup. No `.env` changes, no database connection, no deployment.
- **Preserved:** public registration/login/session behavior, Better Auth 1.7.31 config, three-role authorization, offline Super Admin bootstrap, legacy role migration script, existing dashboards, and historical decisions D-013…D-023 (earlier invitation sections retained as historical records only).
- **Verification:** backend tests 79/79, frontend tests/lint/tsc/build pass (see PROGRESS.md); tests added confirming removed invitation endpoints return 404, public registration/role assignment remain intact, and signup readiness fails closed/forwards.
- **Approval status:** Implemented under the user's Phase 1.3 request. Stop after Phase 1.3 and await explicit approval before starting Phase 1.4.

