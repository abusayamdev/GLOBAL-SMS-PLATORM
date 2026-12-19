# Progress

Status: Phase 2.7 invitation redemption and secure signup implemented; backend unit/API tests and frontend lint/typecheck/build pass; live MongoDB replica-set behavior and production email delivery remain unverified/unconfigured; stop for approval before Phase 2.8
Last updated: 2026-12-19

## Completed
- Completed the read-only full workspace inspection.
- Established the existing planning, client, and server directory structure.
- Added the initial Next.js foundation in `client/`.
- Added the Express/MongoDB health foundation in `server/`.
- Installed and recorded PNPM 12.30.1 foundation usage.
- Verified the Next.js lint and production build at the foundation phase.
- Verified the Express `/api/v1/health` foundation endpoint.
- Audited all planning documents against the inspected foundation.
- Reconciled project foundation status, roadmap phase status, database naming, architecture notes, API foundation, and package structure documentation.
- Updated the client README installation instructions to PNPM-only project usage.
- Evaluated Twilio against official Messaging API, Bangladesh guideline, Sender ID, delivery callback, webhook security, pricing, and Node.js SDK documentation.
- Compared Vonage and Infobip at the documented capability level only; no account or country support is assumed.
- Documented the provider-independent adapter boundary and provider-selection gate.
- Recorded user-approved Twilio Programmable Messaging as the primary provider for initial Single SMS.
- Recorded conditional use of Twilio Messaging Services, Status Callback webhooks, signature verification, environment-based credentials, and Vonage/Infobip as future candidates only.
- Built the public landing-page foundation with a reusable design system, responsive navigation, page sections, and footer; SMS functionality remains unimplemented.
- Verified frontend lint, TypeScript checks, and production build.
- Verified mobile navigation keyboard behavior, in-page links, section-label accessibility, and responsive layouts from 320px through 1440px with no horizontal overflow.
- Implemented the shadcn-based responsive administrator login form with validation, password visibility, remember-me, loading/error states, and a clearly unavailable password-recovery state.
- Added Better Auth email/password configuration with MongoDB adapter, disabled public sign-up, required verified email, database-backed sessions/rate limits, and production-secure HTTP-only cookies.
- Added an exact-origin CORS allowlist, trusted-origin checks, server-generated request IDs, the protected administrator-session API, server-side role/email/verification authorization, and blocked HTTP admin-management routes.
- Added a same-origin Next.js `/api/*` rewrite so browser authentication does not depend on third-party cookie behavior.
- Added the protected `/admin` placeholder and login/logout UI; no dashboard, account provisioning, SMS, or Twilio behavior was implemented.
- Added safe `.env.example` files and local Node environment-file loading. Existing `.env` files were not overwritten.
- Installed the verified shadcn runtime dependencies with PNPM; recorded versions and Better Auth dependencies in D-012.
- Passed 11 isolated backend tests, frontend ESLint, TypeScript validation, and Next.js production build. Verified login rendering, mobile/desktop layout overflow, show/hide password, and missing-credential validation in the browser.
- Confirmed a live MongoDB connection was unavailable during verification. No administrator was provisioned, and no credentials or webhooks were modified.
- Reviewed the clarified Super Admin and invitation-only requirements against the existing Better Auth implementation and current official Admin/Organization documentation.
- Superseded the single-admin planning decisions while preserving their decision history. Documented the target role boundary, hashed single-use invitations, audit requirements, last-Super-Admin protection, and the fact that these are not implemented.
- Added an informational `/signup` page and a login-page link. The page creates no account, accepts no invitation token, and does not enable public registration.
- Checked local environment configuration without displaying values: all required server variable names are set, `BETTER_AUTH_SECRET` meets the 32-byte minimum, and `BETTER_AUTH_URL` matches `FRONTEND_ORIGIN`. The environment is development-mode; the configured MongoDB database name does not identify a test/staging target, so no database connection, account creation, or provisioning was attempted. The client `.env` has no `API_ORIGIN`; development uses the existing localhost default.
- Added safe Atlas staging and secret setup instructions. No environment file, dependency, backend code, or database was changed.
- Reviewed the current Better Auth Admin, Organization, email/password, hooks, and configuration documentation against the proposed four-role model.
- Recorded user approval of D-014: four single-role identifiers, permission boundaries, invitation token/email-verification/expiry/resend rules, fresh authentication, last-Super-Admin protection, offline bootstrap, and configurable one-year initial audit-retention target.
- Reconciled business, security, database, API, architecture, roadmap, and project overview documents to distinguish approved policies from still-proposed endpoint/schema/transaction details.
- Documented that Better Auth's normal sign-up route remains disabled pending a compatibility proof for invitation-gated account creation. No authorization code, API route, collection, or record was created or changed.
- Confirmed installed Better Auth and Mongo adapter versions are 1.7.31 from package metadata, then reviewed the matching upstream source tag and official docs: custom access-control roles and server-side permission checks exist; `disableSignUp` blocks the normal email sign-up endpoint; `requireEmailVerification` prevents session creation during sign-up; the Admin server `createUser` API is not invitation-aware and does not send verification mail.
- Verified local runtime Node.js v24.21.0 is compatible with installed Next.js 16.5.3, Express 5.3.0, and MongoDB driver 7.10.1 declared Node minimums; the server does not pin `engines.node`, so production runtime still needs confirmation. Better Auth's Mongo adapter peer range accepts the installed driver major.
- Confirmed from source that the Mongo adapter uses `ClientSession.withTransaction()` when passed the existing client and can retry callbacks. A custom invitation consume plus user/credential/audit transaction is feasible in principle through a custom endpoint/adapter transaction context, but that exact integration remains unproven. The helper is an undocumented app-level contract in the `@better-auth/core/context` subpath, and `@better-auth/core` is not a direct server dependency. Standalone MongoDB cannot provide the required transaction.
- Documented risks in Admin plugin defaults (`adminUserIds` bypass, broad default `admin` permissions, multi-role setter), non-transactional `banUser` status/session writes, session-age freshness semantics, and the need for an email delivery callback.
- Recorded D-015: retain Better Auth database-backed sessions and secure cookies; do not add separate JWT authentication or the Better Auth JWT plugin.
- No dependencies were installed; no auth configuration, source code, environment file, database, or user record was changed. Source/package inspection was static; no endpoint behavior, tests/build, or live authentication were run.
- Inspected the installed Better Auth 1.7.31 Admin route, MongoDB adapter, and transaction-context implementation. The adapter uses `ClientSession.withTransaction()`; the Admin `createUser` route uses Better Auth's transaction helper, which joins an active transaction through async-local context.
- Confirmed `runWithTransaction` and `getCurrentAdapter` are resolvable from the installed `@better-auth/core/context` subpath using a Windows-safe `pathToFileURL` import. These are undocumented/internal app-level APIs, not a supported stable public transaction API.
- Added an isolated transaction PoC harness at `server/tests/poc/atomic-invitation-transaction.js`. It requires dedicated test-only URI/database/host/replica-set variables, explicit write opt-in, a disposable-database confirmation, a test database-name pattern, an exact host pin, and a writable replica-set `hello` check before Better Auth initialization or writes. It never loads `.env` files or falls back to application MongoDB variables.
- The harness covers valid redemption, same-transaction account/invitation/audit writes, injected rollback failures, replay/invalid/expired/revoked invitations, concurrent redemption, transient callback retry, duplicate email, and disabled public sign-up. It uses unique test identities and performs no cleanup or destructive database operation.
- Verified the harness parses with `node --check`, its missing-configuration preflight reports the required dedicated variable names and stops before connecting, and the role configuration/transient-error test helpers load without a database. All six required dedicated PoC variables are currently absent; no MongoDB connection or database write was attempted.
- `pnpm` was not available on PATH, so the existing server test script was run as its manifest-equivalent `node --test`: 11 tests passed, 0 failed. No dependency was installed to restore the package-manager command.
- **Phase 2.4 integration result: BLOCKED, not passed.** No real replica-set rollback, concurrency, or retry evidence exists. Do not treat the invitation architecture as production-ready.
- Implemented the Phase 2.5 role catalogue with exactly four scalar roles, explicit permissions, unknown-role/permission denial, and a tested last-active-Super-Admin invariant helper.
- Configured Better Auth 1.7.31 custom ACL roles with `viewer` as the default and `super_admin` as the only plugin admin role. Omitted `adminUserIds`; retained blocked Better Auth admin-management HTTP routes; kept public self-registration disabled, database-backed sessions, secure HTTP-only cookies, and the no-JWT decision.
- Added centralized Express middleware for Better Auth session verification, role/permission checks, Super Admin checks, trusted-origin validation, and five-minute session-age freshness. Updated the existing admin-session endpoint to return safe role and capability data.
- Preserved `ADMIN_EMAIL` as a transitional restriction for the `admin` role. No account was promoted and no old restriction was silently removed.
- Added frontend permission/role utilities and integrated permission-aware navigation and dashboard access into the existing workspace gate. No full user-management UI was added.
- Added an offline Super Admin bootstrap script with dry-run default, explicit `--apply`, dedicated non-production target/host/replica-set/confirmation checks, target account validation, transactional role/governance/audit writes, and safe output. The script was not executed; no database was contacted or changed.
- Added role/permission, middleware, auth-config, route/origin, app-session, and bootstrap preflight tests. Backend test suite passes 31/31 using `node --test`; frontend ESLint, TypeScript checks, and the Next.js production build pass. No dependencies were installed and no environment files were changed.
- Updated DECISIONS, SYSTEM_ARCHITECTURE, SECURITY_POLICY, API_SPECIFICATION, DATABASE_DESIGN, DEVELOPMENT_ROADMAP, and PROGRESS to record the actual Phase 2.5 implementation and remaining limits.
- Implemented Phase 2.6 invitation management with a MongoDB Native Driver repository/service, explicit six-state transition helpers, CSPRNG token generation and SHA-256 hash storage, normalized-email/role validation, create/list/resend/revoke/non-consuming validation routes, rate limits, idempotency, and invitation audit persistence. No account creation, redemption, email delivery, public registration, bootstrap, or production workflow was added.
- Verified installed Better Auth 1.7.31 supports server-scoped `auth.api.verifyPassword`; creation and resend verify the current password with request session headers. Password input is removed before route handling and is not logged, persisted, audited, or returned.
- Configured trusted-origin invitation URLs in fragments, returned only once to the authenticated Super Admin on create/resend with `Cache-Control: no-store`; list and token-validation responses expose neither raw tokens nor hashes. Manual secure delivery is temporary because no email provider is configured.
- Implemented conditional state/version updates, token rotation, a unique partial active-invitation-per-email index, idempotency operation records, and fail-closed compensation when create/resend audit completion fails. Invitation/audit writes are not transactionally atomic; revoke is not rolled back if its audit write fails.
- Added a guarded MongoDB replica-set integration harness requiring dedicated disposable-test settings and explicit write opt-in. It was not run because no explicit disposable replica-set configuration was available; no database connection or write was attempted.
- Phase 2.6 focused invitation tests pass 22/22. No dependency was installed and no existing environment file, user record, or production authentication workflow was changed. Frontend files were not affected.
- Implemented Phase 2.7 invitation redemption: lease-bound atomic reservation (`pending → redeeming` with redemption ID/lease/idempotency hash), Better Auth 1.7.31 documented `auth.api.signUpEmail` behind a three-layer fail-closed gate (Express 404 for direct HTTP sign-up, endpoint hook, database user/session hooks), invitation-only role assignment, pre-reservation duplicate/creator checks, real-record verification (defeating Better Auth's synthetic duplicate response), verification dispatch, and single-use consumption. No undocumented internal APIs, direct user/credential inserts, custom hashing, or Admin `createUser` were used (D-019).
- Implemented Super Admin recovery reconciliation (`POST /api/v1/admin/invitations/:id/recover`, password re-verification) resolving stale leases and `recovery_required` invitations from live user-record evidence; enhanced public validation to return status/email to the token holder and to expire stale pending/redeeming invitations.
- Implemented provider-independent email-verification adapter boundary: mock adapter for tests/non-production only; redemption rejects 503 before reservation when no provider is configured. No production provider or credentials were configured or invented.
- Replaced the informational `/signup` page with a functional invitation form: fragment token read client-side and removed from the URL immediately, transient memory only, read-only invited email, name/password/confirm with visibility toggle and requirements, idempotent submit, and pending/expired/revoked/used/recovery/in-progress/verification-pending states matching the Phase 1/login design. Protected-route authorization now also rejects banned accounts.
- Verification: backend `node --test` passes 80/80 (integration suite skipped without disposable replica-set configuration); frontend ESLint passes, `tsc --noEmit` passes, and Next.js production build passes when `API_ORIGIN` is supplied as HTTPS via the process environment (existing local `.env` files were not modified; the build without that override fails on the pre-existing local http `API_ORIGIN` production guard). No dependency was installed, no `.env` file modified, no bootstrap run, and no production/database account was created. A fresh-port smoke check confirmed health 200 and direct `POST /api/auth/sign-up/email` blocked 404; the stale pre-existing dev process on port 3001 predates this change and must be restarted from `server/`.

## Authoritative planning documents
- `project-planning/PROJECT_OVERVIEW.md`
- `project-planning/BUSINESS_REQUIREMENTS.md`
- `project-planning/BUSINESS_POLICIES.md`
- `project-planning/SYSTEM_ARCHITECTURE.md`
- `project-planning/DATABASE_DESIGN.md`
- `project-planning/API_SPECIFICATION.md`
- `project-planning/SECURITY_POLICY.md`
- `project-planning/DEVELOPMENT_ROADMAP.md`
- `project-planning/DECISIONS.md`
- `project-planning/PROGRESS.md`

## Updated during provider evaluation
- `project-planning/PROJECT_OVERVIEW.md`
- `project-planning/BUSINESS_REQUIREMENTS.md`
- `project-planning/BUSINESS_POLICIES.md`
- `project-planning/SYSTEM_ARCHITECTURE.md`
- `project-planning/DATABASE_DESIGN.md`
- `project-planning/API_SPECIFICATION.md`
- `project-planning/SECURITY_POLICY.md`
- `project-planning/DEVELOPMENT_ROADMAP.md`
- `project-planning/DECISIONS.md`
- `project-planning/PROGRESS.md`

## Pending
- Configure and verify the dedicated disposable MongoDB replica-set target, then run `node tests/poc/atomic-invitation-transaction.js` from `server/`; do not use application or production MongoDB configuration.
- Based on actual integration output, decide whether the internal Better Auth transaction-context dependency is acceptable or a supported integration is required before production implementation.
- Implement and integration-test the shared database guard for all future role/status operations; the current helper is not a live concurrent guard.
- Decide whether a five-minute session-age check satisfies fresh authentication or a password challenge is required.
- Implement and test account deactivation/session revocation, email verification delivery, and post-verification session behavior.
- Select an email provider and delivery/retry design before replacing the temporary manual invitation URL delivery.
- Implement the approved configurable one-year initial audit-retention policy after legal/regulatory and legal-hold behavior review.
- Configure a dedicated disposable MongoDB Atlas replica-set database with no production user data; provide the explicit PoC host, database name, expected replica-set name, write opt-in, and confirmation values before running the harness.
- Against an explicitly isolated approved database, verify Better Auth session behavior and the offline bootstrap before any role assignment; no such integration test has been run.
- Run the guarded replica-set integration harness (now including concurrent redemption-claim coverage) against an explicitly configured disposable database before claiming live concurrency, lease, index, or recovery behavior. The Phase 2.4 transaction PoC remains not run; Phase 2.7 does not depend on it (D-019).
- Select and implement a production email-verification provider adapter and configure its credentials via environment variables; until then invitation redemption correctly fails closed with 503 in production.
- Live-verify the signup gate under the real Better Auth MongoDB adapter (hook ordering, AsyncLocalStorage propagation, session suppression) on an isolated database before production use.
- Configure production `API_ORIGIN`, `BETTER_AUTH_URL`, and `FRONTEND_ORIGIN` consistently before deployment.
- Bangladesh provider/account route, sender registration, and pricing verification.
- Country-specific route capability evidence.
- MongoDB Atlas cluster/network configuration and live authentication collection/index creation.
- Retention periods for non-audit data and legal/hold-specific adjustments to the approved audit-retention target.
- Jurisdiction-specific compliance review.

## Known issues
- The workspace has a public landing page and authentication foundation but is not yet a functioning SMS application.
- The admin page is a protected placeholder; no dashboard, SMS API, or SMS provider adapter is implemented.
- Role definitions, explicit permission mapping, middleware, Better Auth custom ACL configuration, and the role-aware session response are implemented. The legacy `ADMIN_EMAIL` restriction remains for `admin` only while migrating existing authorization.
- User/role/status APIs, SMS endpoints, global audit workflows/retention, production email delivery, account deactivation/session revocation, and the full management UI remain unimplemented. Invitation management, redemption, and recovery APIs are implemented and unit-tested, but have not been tested against a live MongoDB replica set; production signup remains unavailable until an email provider is configured.
- The last-Super-Admin pure helper and bootstrap-only governance record do not prove a transactional guard for future role/status operations.
- The offline bootstrap implementation has not connected to MongoDB, performed a write, or been verified against a live isolated database.
- The `/signup` page is a functional invitation-redemption form; it does not enable public registration and fails closed when no email provider is configured.
- End-to-end authentication and transaction safety are not claimed: no dedicated disposable replica-set MongoDB configuration is available, so no connection or database write was attempted in Phase 2.7. Cross-collection atomicity is not claimed.
- Twilio is selected, but no provider account or destination country is configured or enabled.
- Vercel and MongoDB regional settings remain unselected.
- The package manifests remain separate; a root PNPM workspace has not been approved.
- No provider account, credentials, sender registration, country enablement, or route test exists.
- Twilio Bangladesh pricing could not be verified from the tested public country URL because it redirected to United States pricing; obtain current account/route-specific pricing before enabling destinations.

## Next recommended task
Phase 2.7 is complete. Stop and wait for approval before Phase 2.8. Keep public sign-up disabled. Before production use, configure a disposable replica-set database to run the guarded integration harness, live-verify the signup gate/session behavior, and select/configure a production email-verification provider. Do not use production MongoDB or the superseded single-admin CLI procedure. Restart any running dev server from `server/` so it loads the current code and `server/.env` (launching from the workspace root cannot resolve `.env` and fails with missing `FRONTEND_ORIGIN`).
