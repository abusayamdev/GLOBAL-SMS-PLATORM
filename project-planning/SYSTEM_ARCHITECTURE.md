# System Architecture

Status: Phase 1.5 live development authentication persistence verified against owner-approved `GLOBALMessage`; environment separation and CLI Super Admin setup prepared; public registration + three-role authorization + dashboard design complete; production remains separate/unconfigured and operational SMS/user-management APIs remain unimplemented
Last updated: 2026-12-19

## Architecture summary
The MVP has three layers:

```text
Browser
  -> Next.js App Router admin UI
  -> Express.js API (Vercel Serverless Function)
      -> Better Auth session verification
      -> Native MongoDB repositories
      -> SMS provider adapter
      -> External SMS provider
External SMS provider
  -> Signed delivery-receipt webhook
  -> Express.js API
      -> Webhook validation
      -> Idempotent message update
      -> MongoDB
```

## Frontend architecture
- Next.js App Router with TypeScript.
- Tailwind CSS and shadcn/ui.
- Lucide React.
- Recharts only when reporting implementation is approved.
- Current foundation: Next.js 16.5.3, React 19.3.1, TypeScript, Tailwind CSS 4.3.5, shadcn Base UI components, and Lucide React are installed.
- Public pages `/`, `/features`, `/pricing` (placeholder pricing), `/about`, `/contact` (UI preview, no delivery claim) and the preserved `/login` + `/signup` authentication pages are implemented and remain public for logged-out and authenticated visitors (no forced redirect away from public pages). Role-specific dashboard previews exist at `/user`, `/admin/*` and `/super-admin/*`, protected server-side by Next.js 16 `client/src/proxy.ts` (which calls `GET /api/v1/admin/session` with request cookies and enforces role/return-URL policy) plus the shared dashboard shell's server-session verification. Auth-aware public navbar, auth-page headers and dashboard profile menus share `AuthSessionProvider` state from the server-authoritative session endpoint; profile menus expose name/email/role label, the role-correct Dashboard/Home link, settings and logout. Navigation is role-specific and filtered by server permissions. Dashboard demo fixtures live in `client/src/lib/demo-data.ts` and are labelled sample/design data.
- New frontend surfaces use Tailwind CSS utilities with shadcn/ui-style components in `client/src/components/ui/` (badge, table, dialog, progress, textarea etc.). No new custom stylesheet is imported for dashboard/public-page UI; existing `globals.css` remains for the approved auth/landing design. Charts are dependency-free Tailwind/SVG-free bar layouts (no Recharts dependency added).
- Browser `/api/*` requests use a same-origin Next.js rewrite to the Express API. `API_ORIGIN` is required for production builds, must use HTTPS in production, and defaults to `http://localhost:3001` only in development.
- Server rendering/actions must never expose provider credentials or bypass API authorization.
- Frontend calls versioned API endpoints; it does not access MongoDB directly.

## Backend architecture
- Node.js, Express.js, ES Modules, plain JavaScript.
- Minimal modular layers: routes, middleware, controllers, validation, services, repositories, and provider adapters.
- Centralized error handling and consistent JSON responses.
- Direct single-SMS submission in the MVP.
- Provider HTTP calls occur synchronously; no queue or worker is introduced.
- Current foundation: Express 5.3.0 exports the API, exposes `GET /api/v1/health` (liveness only, no database readiness claim), the protected admin-session endpoint, and Better Auth authentication/session routes (public email/password sign-up and sign-in). Legacy invitation routes were removed in Phase 1.3 and return 404. Better Auth is mounted before JSON parsing. SMS services, repositories, user-management APIs, and provider adapters are not implemented.
- Phase 1.5A environment separation: startup config requires explicit `NODE_ENV` + matching `DATABASE_ENVIRONMENT` (`development`/`production`) with no fallback; validates `MONGODB_URI`/`MONGODB_DB_NAME` and rejects mismatches without echoing credentials. One validated MongoDB client/database instance is shared by Better Auth's adapter and readiness/session paths. `server/index.js` closes the HTTP server and MongoClient gracefully on SIGINT/SIGTERM when executed directly; module import remains side-effect-free. Local `server/.env` was not modified and still lacks `DATABASE_ENVIRONMENT`, so startup fails closed until the owner adds the approved value.
- Future background processing must use the existing message and provider command abstractions without changing the API contract.

## Authentication architecture
- Better Auth 1.7.31 with `@better-auth/mongo-adapter` 1.7.31 and the existing MongoDB Node.js driver 7.10.1.
- The inspected Node.js runtime is v24.21.0; installed Next.js 16.5.3 requires Node >=20.9.0, Express 5.3.0 requires >=18, and MongoDB driver 7.10.1 requires >=20.19.0. These package constraints are compatible. The server manifest does not declare `engines.node`; confirm the production Vercel runtime separately.
- The Better Auth Mongo adapter declares MongoDB driver peer compatibility for major versions 6 and 7; installed mongodb 7.10.1 is within range. The existing Express 5 catch-all `/api/auth/*splat`, Better Auth handler-before-JSON-parser order, and `fromNodeHeaders` session lookup match the official Express integration.
- Use Better Auth's database-backed sessions and secure HTTP-only cookies. No separate JWT authentication or Better Auth JWT plugin is approved at this stage.
- MongoDB 4.2 or later is required. [Official MongoDB adapter documentation](https://better-auth.com/docs/adapters/mongo)
- Email/password sign-in and public self-registration are enabled (Phase 1.1); public registration forces the server-assigned `user` role and rejects privileged fields. Email verification is required only when a configured provider adapter exists. Password recovery is not configured.
- Current code blocks Better Auth's built-in HTTP user-management routes. The role-aware session endpoint uses a verified Better Auth session, stored scalar application role, active-account check, and explicit permissions. Legacy invitation routes and the `invitations.manage` permission were removed in Phase 1.3. The `ADMIN_EMAIL` authorization restriction was removed in Phase 1.2; admin authorization is role-based only. User/role/status management APIs do not exist yet.
- The previously documented `corepack pnpm dlx auth@1.7.31 create-admin ... --role admin` command is not a Super Admin provisioning process. Do not run it for the approved role model. An offline, dry-run-first bootstrap script now exists but has not been run; its database behavior is unverified.
- Sessions and rate limits use MongoDB. Cookies are HTTP-only, `SameSite=Lax`, and secure in production. The API accepts only the configured `FRONTEND_ORIGIN`.
- `BETTER_AUTH_URL` must equal the public frontend origin and use HTTPS in production. The same-origin Next.js rewrite keeps browser cookies scoped to the frontend host and avoids relying on cross-site cookies.
- Local environment examples are in `server/.env.example` and `client/.env.example`. The server requires `NODE_ENV`, matching `DATABASE_ENVIRONMENT`, `MONGODB_URI`, `MONGODB_DB_NAME`, `BETTER_AUTH_SECRET` (at least 32 bytes), `BETTER_AUTH_URL`, and `FRONTEND_ORIGIN`; `ADMIN_EMAIL` is no longer required for authorization (legacy bootstrap only). The client requires `API_ORIGIN` in production. Development uses the owner-approved dedicated `GLOBALMessage` database (or a recommended `global_sms_development` database); production must use a separate database (for example `global_sms_production`) and independent credentials.
- Phase 1.5 live development verification (owner-approved `GLOBALMessage`): connection ping/replica-set identity, Better Auth collections/indexes, public registration persistence, password hashing, login/session persistence, logout session deletion, and role-based redirects were verified against the real Atlas development database on 2026-12-19. Demo accounts exist only in `GLOBALMessage`; pre-existing admin was preserved. Production setup is separate/unconfigured; initial Super Admin setup remains prepared as CLI-only `server/scripts/setup-super-admin.js` (not executed), and legacy `bootstrap-super-admin.js` remains a legacy-admin promotion script only.

### Approved user-management baseline
- Use exactly one role per user: `super_admin`, `admin`, `operator`, or `viewer`. The approved permission matrix is in `BUSINESS_REQUIREMENTS.md`; no implicit role inheritance.
- The pinned Better Auth 1.7.31 Admin plugin supports custom access-control statements and role maps. Its default `admin` role has broad user/session permissions. Its permission helper treats any configured `adminUserIds` entry as an unconditional allow; keep `adminUserIds` empty, with no bypass exception approved. The platform must still enforce domain permissions in Express and keep built-in `/api/auth/admin/*` HTTP routes blocked.
- Better Auth 1.7.31 stores role strings in a comma-separated field and the Admin `setRole` method accepts a role array. Enforce one scalar allowlisted role in every application endpoint; do not expose the built-in set-role route.
- The runtime `ADMIN_EMAIL` equality check is not sufficient for multiple administrators. It must not be the long-term authorization rule; whether to retain it only as an initial-bootstrap guard or retire it is an implementation decision.
- Better Auth's Organization invitations are scoped to an organization. The documented acceptance flow requires a signed-in user whose email matches the invitation, so it does not by itself provide the required platform-wide invitation-based account setup or hashed-token storage. Keep public sign-up disabled while a supported invitation-aware creation flow is designed and reviewed.
- Store only a digest of a token with at least 256 bits of cryptographic randomness. Bind each invite to normalized email and assigned role, default expiry 48 hours (configurable), email verification, single use, and invalidation of the previous token on resend. Consume atomically with account creation; retain consumed/revoked records and never log raw tokens.
- Only an existing Super Admin may manage users/invitations or assign another user's role, including granting `super_admin`; no user may change their own role. Require fresh authentication for sensitive privilege changes and protect the last active Super Admin against concurrent role/status changes. Deactivation must block future login and revoke sessions.
- Reuse `audit_events` for invitation, role, account-status, and initial-bootstrap history with safe metadata. Credentials, password values, and raw tokens are prohibited from audit records.
- Initial audit retention target is one year and must be configurable; legal/regulatory requirements may override it. The retention implementation and legal-hold behavior remain to be designed.

### Phase 2.5 role foundation — implemented; live database behavior unverified
- `server/auth/role-permissions.js` defines the exact four scalar roles and an explicit allowlisted permission catalogue. Unknown roles, role arrays, and unknown permissions fail closed. Super Admin receives all catalogue permissions; Admin is limited to operational permissions; Operator is limited to send/read/use permissions; Viewer is limited to dashboard/report/message-metadata reads, with content and PII represented separately and denied.
- Better Auth 1.7.31 Admin plugin configuration uses the custom access-control statements/roles, `viewer` as `defaultRole`, and `super_admin` as the sole `adminRoles` value. No `adminUserIds` bypass is configured. Built-in `/api/auth/admin/*` HTTP routes remain blocked. The application permission catalogue and Express middleware remain authoritative for business APIs.
- `server/auth/authorization-middleware.js` provides session, permission, Super Admin, trusted-origin, session-age, and explicit password-reverification middleware. Phase 2.5 implemented `GET /api/v1/admin/session`; Phase 2.6 adds invitation create/list/resend/revoke and public token-validation endpoints. No user/role/status API or account-redemption endpoint is implemented.
- `GET /api/v1/admin/session` now returns only safe identity, role, explicit permission identifiers, and session expiry after verified-session/permission checks. `client/src/lib/permissions.ts` provides role validation and permission-based navigation/route helpers; the existing admin workspace gate uses them for UI visibility only. No full user-management UI or operational dashboard exists.
- `ADMIN_EMAIL` is retained as a transitional restriction for users with the `admin` role, not as the general multi-role authorization model. The offline bootstrap requires the target to be the verified, active legacy `admin` account and, when `ADMIN_EMAIL` is configured, requires an exact normalized email match. No account was silently promoted.
- `requireFreshAuthentication` checks Better Auth session creation age. `session.freshAge` is configured to five minutes, matching the middleware default. This is not a password reauthentication challenge; no sensitive role-change route currently uses the helper.
- `preservesLastActiveSuperAdmin` is a fail-closed invariant helper with unit tests, not a database transaction/serialization mechanism. There is no role/status endpoint yet, and last-active-Super-Admin protection has not been verified against concurrent database writes.
- `server/scripts/bootstrap-super-admin.js` is offline-only, dry-run by default, requires explicit `--apply` for writes, and validates a dedicated disposable/staging database name, exact host, expected writable replica set, explicit confirmation, target account, and legacy email alignment. Its Native Driver role update, governance record, and audit insert share a MongoDB transaction in the script. It has not been run against any database; no bootstrap or user-role write was made.
- Phase 2.5 verification passed the isolated backend suite (31/31), frontend ESLint, TypeScript checks, and Next.js production build. These checks do not prove live Better Auth sessions, MongoDB bootstrap, replica-set transaction behavior, or production authorization.
- Better Auth custom access control is source-verified in 1.7.31 for role-based permission checks, including server-side `auth.api.userHasPermission`. It is suitable for the plugin's permission resources, but does not replace the platform's explicit authorization checks on Express business APIs. Test every approved role/action pair.
- Only an existing `super_admin` may grant roles, including `super_admin`, to another user; self-role changes are forbidden. Better Auth 1.7.31 exports `freshSessionMiddleware` from `better-auth/api`; it checks `session.createdAt` against `session.freshAge` (default one day). Sensitive custom endpoints must apply a short explicit threshold. Decide whether this session-age check satisfies product "fresh authentication" or an additional password challenge is required.
- Keep Better Auth's `/api/auth/admin/*` routes blocked. Use purpose-built routes with explicit permission checks, auditing, validation, and tests.
- Better Auth 1.7.31 `banUser` marks the user banned and deletes all sessions; its session-create hook rejects banned users. The route performs the user update and session deletion as separate adapter operations, not one explicit transaction. Deactivation therefore needs an outer transaction or an independently fail-closed account-status check on every protected request. Verify the chosen active/deactivated semantics; `unbanUser` only clears ban fields.
- The current `/api/v1/admin/session` check and `AdminSessionGate` return safe role/capability data for UI use. The role-aware UI does not replace authorization on future APIs.
- Protect the last active Super Admin with a transaction or another safe atomic serialization strategy for every future role/status mutation. A count-then-update check alone is insufficient. The current helper and bootstrap-only governance write do not implement or prove the full concurrent invariant.

### Frontend authorization — requirements approved; URL map remains proposed
- Keep public-site navigation separate from the authenticated workspace. Show/hide workspace navigation according to permissions; frontend visibility is UX only and never authorizes a request.
- Super Admin navigation includes user/invitation management, settings, audit, and operational features. Admin navigation includes SMS, contacts/groups, Sender IDs, messages, and reports. Operator navigation includes send and permitted history, with approved contacts/groups for use only. Viewer navigation is read-only and excludes message content/recipient PII by default.
- Candidate routes such as `/admin/users`, `/admin/invitations`, `/admin/settings`, `/admin/audit`, `/admin/sms`, `/admin/contacts`, `/admin/contact-groups`, `/admin/sender-ids`, `/admin/messages`, and `/admin/reports` remain proposed URL names.
- Every page needs a role-aware route gate and every data/API request must independently enforce the required permission. Unauthenticated users go to `/login`; authenticated users lacking permission receive an access-denied state. Do not rely on `AdminSessionGate` as-is for multiple roles.
- A session/capabilities response may return safe role and permission identifiers for rendering navigation; it must not include secrets or serve as the backend authorization decision.

### Phase 2.6 invitation management — historical (removed in Phase 1.3; live MongoDB behavior never verified)
- `server/invitations/` contains a MongoDB Native Driver repository, service, explicit state machine, token helpers, audit repository, rate limiter, and Express routes. The collection is `user_invitations`; the repository lazily creates a unique token-hash index, a unique partial index for one active invitation per normalized email, and lookup/recovery, idempotency-operation, and rate-limit indexes. No database connection or index creation was performed.
- `POST /api/v1/admin/invitations`, `GET /api/v1/admin/invitations`, `POST /api/v1/admin/invitations/:id/resend`, `POST /api/v1/admin/invitations/:id/revoke`, and `POST /api/v1/invitations/validate` are implemented. The first four use Super Admin authorization; validation is public, rate-limited, and returns only a boolean. Public sign-up remains disabled and no account creation or redemption API exists.
- Tokens contain 256 bits of CSPRNG entropy; only SHA-256 digests are persisted. Create/resend return a trusted-origin URL fragment exactly once to the authenticated Super Admin, with `Cache-Control: no-store`; list/validation never expose token hashes or raw tokens. No email provider is configured, so secure manual delivery is temporary.
- `auth.api.verifyPassword` from Better Auth 1.7.31 is called with current request session headers for creation/resend. Its server-scoped installed API is used; password input is removed before the handler and is not logged, persisted, audited, or returned. Session-age freshness is not substituted for this check.
- State transitions are conditional and versioned. Resend swaps the digest and expiry in one atomic document update; a unique partial email index prevents multiple active invitations. Create/resend/revoke use hash-derived idempotency operation identifiers. Public token validation does not consume an invite. Audit and invitation writes are separate and are not transactionally atomic; create/resend attempt fail-closed compensation if audit/operation completion fails, and failures are surfaced safely.
- Phase 2.6 unit/API tests pass 22/22. The guarded real-replica-set harness was not run because no explicit disposable test database configuration was supplied. MongoDB index behavior, uniqueness under actual concurrency, and database-backed rate limiting remain unverified. No frontend code was changed.

### Phase 2.7 invitation redemption — historical (removed in Phase 1.3; live database behavior never verified)
- `server/invitations/redemption-service.js` orchestrates redemption and recovery; `server/auth/signup-gate.js` holds the fail-closed Better Auth gate; `server/auth/email-verification.js` is the provider-independent delivery boundary; `server/auth/user-repository.js` is read-only reconciliation access. The `/signup` page is a functional client form (fragment token, transient memory only).
- Compatibility (Better Auth 1.7.31, source-verified): `signUpEmail` rejects when `disableSignUp` is true even for server API calls, so production wiring relaxes it only when the gate is configured. Three fail-closed layers then apply: (1) Express returns 404 for direct HTTP `POST /api/auth/sign-up/email`; (2) documented `hooks.before` requires the redemption AsyncLocalStorage context, matching email, and no privileged body fields; (3) documented `databaseHooks.user.create.before` re-reads the reserved invitation and overrides role/`banned`/`emailVerified` from it, returning `false` for every non-reserved creation (including Admin `createUser`, which is not used). Without the gate, `createAuthOptions` keeps `disableSignUp:true`.
- Roles come only from the invitation record (re-validated creator is a verified Super Admin at redemption); the Admin plugin's default `viewer` hook runs first and is overridden by the gate hook. Password hashing/policy (8–128) remain Better Auth's; `requireEmailVerification:true`, `autoSignIn:false`, `autoSignInAfterVerification:false`, `sendOnSignUp:false` with explicit `auth.api.sendVerificationEmail` dispatch.
- The Option A state machine is unchanged: `pending → redeeming → consumed|recovery_required`, controlled recovery to `consumed|revoked`. Reservation stores redemption ID/lease/idempotency hash; created user ID is recorded before verification dispatch. Uncertain outcomes (including Better Auth's synthetic duplicate response) are resolved by reading the user collection and land in `recovery_required` for the Super Admin recovery endpoint. No undocumented Better Auth internal APIs, direct user/credential inserts, custom password hashing, or cross-collection transaction are used.
- Residual risk: the gate depends on documented hook/AsyncLocalStorage behavior in pinned 1.7.31 and has only unit-level evidence; envelope/record verification, lease timing, and a tiny race between gate check and insert after a lease-expiry revoke are documented in SECURITY_POLICY.md. The Phase 2.4 transaction PoC remains blocked/not run and is not part of this design. Do not mark redemption production-ready until replica-set integration and a configured email provider are verified.

### Phase 2.3 redemption design investigation (historical; not implemented)
- Default expiry is 48 hours and configurable. Resending invalidates the previous token. Reject invalid, expired, revoked, consumed, or email-mismatched invitations; successful redemption is single-use and atomic with account creation.
- Better Auth 1.7.31 `signUpEmail` explicitly rejects requests when `emailAndPassword.disableSignUp` is true. Its before hooks are not a supported bypass for the disabled-sign-up policy. The Admin plugin's server-side `createUser` method can create a password credential with a requested role without public sign-up, but it does not itself send verification mail; it must only be called inside a tightly controlled invitation endpoint and the role must come from the stored invitation.
- `signUpEmail` creates user, credential, and (when enabled) session in `runWithTransaction`; with `requireEmailVerification: true`, its source returns before session creation. Therefore invitation completion should create an unverified account and send verification after commit. Do not issue a session before verification; whether to auto-sign-in after verification or require a subsequent sign-in remains open. The existing config has no email verification delivery callback, so this cannot work end to end yet.
- The existing `mongodbAdapter(database, { client: mongoClient })` enables transactions by default in Better Auth 1.7.31. Its source uses `ClientSession.withTransaction`; transient transaction errors may rerun the callback. Standalone MongoDB does not support transactions. A custom Better Auth endpoint can potentially compose invitation consumption and `auth.api.createUser` through the same ambient adapter transaction, because `runWithTransaction` joins an active transaction. However, that helper is exported from `@better-auth/core/context`, is not documented as a stable app-level transaction API, and `@better-auth/core` is only a transitive dependency in the current strict PNPM layout. An implementation may need an explicitly pinned direct dependency or a supported alternative. This exact nested/custom-model integration remains a required isolated compatibility test; do not assume direct native collection calls join that session.
- Use a conditional single-winner claim on `{tokenHash, status: PENDING, expiresAt: {$gt: now}}`, with the invitation and Better Auth account/credential writes plus audit event in one transaction. Retry callbacks must be side-effect-free; send mail only after commit. A unique user-email index is also required, and startup must not accept invitations until required unique indexes are confirmed.
- Email-provider selection and post-redemption verification delivery/retry handling remain open. Invitation-management manual delivery is temporary; the one-time admin response URL uses a fragment.

### Phase 2.3 Better Auth compatibility report — investigation only
- The server manifest, lockfile, and installed package metadata confirm Better Auth and its Mongo adapter are `1.7.31`, MongoDB Node.js driver is `7.10.1`, and Express is `5.3.0`; the client also has Better Auth `1.7.31`. The installed package output and exact upstream `v1.7.31` source tag were inspected. No auth endpoint, transaction, or live database behavior was executed.
- **JWT decision:** retain Better Auth's database-backed cookie session architecture. Do not add a JWT authentication system or Better Auth JWT plugin. A signed session cookie is transport for the server-side session identifier, not a separate JWT authentication design.
- **Custom permission model:** configure explicit Better Auth custom roles for compatibility, but keep application business permissions authoritative in server-side Express middleware/services. The plugin's default `admin` ACL is too broad; its `adminUserIds` check bypasses ACL permissions; and its role setter accepts multiple roles. Do not expose plugin admin routes.
- **Invitation-only feasibility:** feasible as a custom, invitation-gated Better Auth server endpoint without enabling public sign-up, but atomicity is conditional on a custom plugin/adapter transaction integration being proven. Direct `signUpEmail` cannot be used while `disableSignUp` remains true. A hook alone is not an atomic redemption mechanism.
- **Recommended redemption:** validate the opaque token without revealing invite status; hash it immediately; read the normalized invite email and role from the stored invite; derive the authoritative email/role from that record; in one MongoDB transaction atomically consume the pending unexpired invitation, create the Better Auth user and credential with that role, and append a redacted audit event. After commit, deliver email verification. Never issue a session for an unverified account. Whether successful email verification auto-creates a session or requires normal sign-in remains an implementation/product decision.
- **MongoDB transaction caveat:** the installed adapter passes its client and supports transaction callbacks, including retries, but a custom invitation collection operation must use the exact same transaction adapter/session as Better Auth user/account creation. Transactions require a replica set or sharded deployment. A standalone local MongoDB cannot satisfy the approved atomicity invariant.
- **Express authorization:** the server calls `auth.api.getSession` with request headers. Phase 2.5 replaced the obsolete single-admin middleware with server-validated role/permission checks; Phase 2.6 composes these checks on invitation management routes. Never rely on session data sent by the browser. User/role/status and operational routes are not implemented.
- **Fresh authentication:** Better Auth 1.7.31 exports `freshSessionMiddleware` from `better-auth/api`; it checks session creation time against configured `session.freshAge` (default one day). The Admin plugin's `setRole` handler does not use it. Apply a short explicit threshold on sensitive custom endpoints; decide whether this satisfies the approved freshness requirement or an additional password challenge is required.
- **Deactivation:** the 1.7.31 `banUser` source updates the banned fields then deletes sessions, while the new-session hook rejects banned users. Since the two writes are not wrapped together by that endpoint, use a transaction plus request-time active-status authorization; keep cookie caching disabled if immediate revocation is required.
- **Initial Super Admin:** the existing `create-admin --role admin` CLI is not suitable. Use a separate offline, one-time bootstrap that creates only the approved `super_admin`, verifies email through a controlled process, rejects repeat execution, preserves the last-Super-Admin guard, and emits no password/token. Do not expose it through HTTP.

### Phase 2.4 atomic invitation transaction PoC — integration blocked
- The isolated harness is `server/tests/poc/atomic-invitation-transaction.js`. It uses Better Auth 1.7.31 `auth.api.createUser` for the user and credential writes, a custom test-only plugin schema for invitation/audit models, and Mongo adapter operations for all transactional writes.
- The harness opens an outer Better Auth transaction via `runWithTransaction` and resolves the active adapter via `getCurrentAdapter`; Better Auth's Admin `createUser` route also calls `runWithTransaction`, which source inspection shows joins an already active transaction in async-local context. The invitation state change, Better Auth user+credential writes, and audit insert are intended to share that adapter transaction.
- This integration depends on `runWithTransaction` and `getCurrentAdapter` exported from the transitive `@better-auth/core/context` package. Better Auth 1.7.31 source marks this transaction context as internal; it is not a documented stable application API. Source compatibility is not proof of transaction behavior, and the harness is not production auth code.
- The harness requires `BETTER_AUTH_POC_MONGODB_URI`, `BETTER_AUTH_POC_DB_NAME`, `BETTER_AUTH_POC_ALLOWED_HOST`, `BETTER_AUTH_POC_EXPECTED_REPLICA_SET`, `BETTER_AUTH_POC_ENABLE_WRITES=1`, and `BETTER_AUTH_POC_CONFIRM_DISPOSABLE_DB=I_CONFIRM_DISPOSABLE_TEST_DATABASE`. It rejects non-test database names, a host mismatch, a match with configured application MongoDB settings, or a server that does not report the expected writable replica set and transaction-capable wire version. It reads no `.env` file and never uses `MONGODB_URI` as a connection fallback.
- Test coverage is prepared for valid redemption, invitation/user/credential/audit atomicity, forced rollback after invitation consumption/user creation/audit insertion, duplicate/replayed/expired/revoked/invalid invitations, concurrent redemption, an injected transient transaction callback retry, duplicate email, and disabled public sign-up. Email delivery is deliberately absent from transaction callbacks.
- Static checks passed: JavaScript syntax check; missing-config preflight stopped before connection; role definitions and transient-error labeling loaded without a database. The dedicated PoC environment is not configured, so the harness did not connect or write. No integration test result is claimed, and rollback/concurrency/retry safety remains unproven.
- Run only against a disposable test replica set after supplying all dedicated values: from `server/`, execute `node tests/poc/atomic-invitation-transaction.js`. It leaves uniquely named PoC records in place and performs no cleanup or destructive database operation.

```mermaid
flowchart LR
  SA[Super Admin browser] -->|session cookie| API[Express API and permission checks]
  API -->|auth.api.getSession| BA[Better Auth 1.7.31]
  API -->|invitation/user operations| TX[Custom Better Auth endpoint and Mongo transaction]
  INV[Invitee /signup] -->|opaque token + password| TX
  TX -->|same transaction: consume invite + user + credential + audit| DB[(MongoDB replica set)]
  TX -->|after commit| MAIL[Verification email delivery]
  MAIL -->|verification link| INV
  INV -->|verified email, then sign-in| BA
  BA -->|server-side session cookie| INV
  DB --- BA
```

The diagram is the recommended design, not an implemented or live-verified flow. The Phase 2.4 harness has not been run against MongoDB; exact custom endpoint transaction wiring, verification mail delivery, step-up authentication, and bootstrap mechanics remain to be tested and approved.

### Required implementation verification
No endpoint, database, build, or authentication tests were run in this investigation. Before release, test:
- Direct `POST /api/auth/sign-up/email` remains rejected, while only a valid invitation can use the separate acceptance path.
- All four roles against every protected Express permission; reject missing/array/unknown roles, invitee role tampering, self-role changes, and non-Super-Admin management attempts.
- Invalid, altered, expired, revoked, consumed, and email-mismatched invitation tokens, plus resend invalidation and generic error responses.
- Two simultaneous redemptions of one invite yield exactly one account/session outcome; injected user/account/audit failures roll back invitation consumption.
- Unique email and token-hash indexes are confirmed before enabling acceptance; verify the transaction path on disposable MongoDB replica-set staging, including a forced transient retry.
- Verification email is sent only after commit; a mail failure does not expose a token in logs or create an authenticated unverified session.
- Email verification then sign-in/auto-sign-in according to the selected policy; logout and session retrieval.
- Deactivation denies new sign-in, revokes active sessions, and leaves no session-cached access; reactivation requires Super Admin and audit.
- Fresh-session threshold and any password step-up for role changes; concurrent demotion/deactivation cannot remove the last active Super Admin.
- Bootstrap cannot be repeated or called over HTTP; audit entries exclude passwords, session secrets, and raw invitation tokens.

**Sources reviewed (2026-12-19):** [Better Auth Admin docs](https://better-auth.com/docs/plugins/admin), [MongoDB adapter docs](https://better-auth.com/docs/adapters/mongo), [email/password docs](https://better-auth.com/docs/authentication/email-password), [session management docs](https://better-auth.com/docs/concepts/session-management), [Express integration docs](https://better-auth.com/docs/integrations/express), [hooks docs](https://better-auth.com/docs/concepts/hooks), and the pinned upstream [sign-up source](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/better-auth/src/api/routes/sign-up.ts), [Admin plugin source](https://github.com/better-auth/better-auth/tree/v1.7.31/packages/better-auth/src/plugins/admin), [Mongo adapter source](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/mongo-adapter/src/mongodb-adapter.ts), and [transaction context source](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/core/src/context/transaction.ts).

### Safe MongoDB Atlas setup for future authentication verification
1. Create a dedicated disposable staging project/database with no production user data. Use a dedicated database user with access limited to that database and restrict Atlas network access to the required development/deployment sources.
2. In the existing `server/.env`, set `MONGODB_URI` from the staging Atlas driver connection details and `MONGODB_DB_NAME` to that staging database. Do not overwrite an existing `.env` file or paste its values into chat, source code, or logs.
3. Set `BETTER_AUTH_SECRET` to a cryptographically random value of at least 32 bytes using a password manager/secret manager or secure generator. Store it directly in the local environment or deployment secret store; do not print it.
4. Set `BETTER_AUTH_URL` and `FRONTEND_ORIGIN` to the exact same frontend origin. The local example is `http://localhost:3000`; production origins must use HTTPS. The frontend `API_ORIGIN` is only required for production; development defaults to `http://localhost:3001`.
5. Do not start the Better Auth server or run provisioning until the target is confirmed as isolated staging: initialization may create authentication collections and indexes. The existing `ADMIN_EMAIL`/`admin` CLI setup is superseded and must not be used to create the new Super Admin.

## Database architecture
- MongoDB Atlas.
- Native `mongodb` Node.js driver only.
- No Mongoose, Prisma, or ODM.
- MongoDB collections are documented in `DATABASE_DESIGN.md`.
- A single MongoDB client is reused across serverless invocations where supported by warm instance reuse. It is passed to the Better Auth adapter for transaction support.
- Better Auth manages its user, session, account, verification, and rate-limit collections and their indexes. MongoDB schema generation/migration is not required for this adapter; index creation is asynchronous.
- No cross-region multi-registry assumption is made.

## SMS provider architecture
### Provider-independent boundary
Country detection, E.164 normalization, eligibility checks, business rules, internal message records, and internal status transitions belong to the SMS domain service. Adapters handle only provider-specific request/response formats, capabilities, and webhook verification/normalization. A provider adapter must not decide whether a Sender ID is approved; it receives a previously approved sender configuration and must reject unsupported combinations.

Proposed adapter contract:

```text
getCapabilities({ countryCode, senderType })
submitMessage({ toE164, sender, text, messagingServiceId?, statusCallbackUrl, correlationId })
verifyWebhook({ url, method, headers, contentType, rawBody, parsedBody })
normalizeWebhook({ headers, parsedBody }) // normalized message ID, status, error, event time
getMessageStatus(providerMessageId) // optional provider capability
```

Platform services depend on a normalized result: provider message ID, accepted/rejected/indeterminate submission, provider status, and optional segment/cost metadata. Webhook events map to internal `DELIVERED`, `FAILED`, or `UNKNOWN` states without leaking provider-specific status names into business logic.

The platform's idempotency key prevents duplicate local submissions. Do not assume a provider honors that key. If a submission times out after it may have reached the provider, record an indeterminate outcome and reconcile it; do not automatically resubmit and risk sending a duplicate.

### Provider selection

Twilio Programmable Messaging API is the approved primary provider for the initial single-SMS integration. Vonage and Infobip are future candidates only; they are not active integrations.

Use a Twilio Messaging Service when its configured sender pool, country matching, sender selection, and status callback setup are appropriate for the destination. Before use, verify that the service cannot select an unapproved sender or an unintended fallback for that country. Where a Messaging Service is not suitable, use an explicitly configured and verified sender through the same adapter. Do not let provider-side sender selection bypass platform country/Sender ID eligibility checks.

The provider choice does not approve any destination, route, use case, or Sender ID. Country enablement requires current provider/account-specific evidence and an approved sender configuration.

| Candidate | Verified capabilities relevant to MVP | Open verification |
|---|---|---|
| Twilio (approved primary) | Programmable Messaging REST API accepts E.164 recipients and a sender or Messaging Service; Messaging Services support sender pools and asynchronous delivery status callbacks. Official `twilio-node` supports Node.js 20, 22, and 24. | Account-specific access, approved use case, Bangladesh route quality, sender registration, exact current costs, throughput, and support response commitments. |
| Vonage (future candidate) | Official SMS API documentation describes outbound messaging and delivery receipts. | No integration approved; country/operator support, sender registration, costs, route quality, and selected API/version require evaluation if proposed later. |
| Infobip (future candidate) | Official documentation describes SMS submission, delivery reports, and sender provisioning. | No integration approved; country/operator support, sender registration, costs, route quality, and account-specific terms require evaluation if proposed later. |

Do not route production messages until account, country, sender, pricing, and compliance verification are documented and the destination is explicitly enabled.

Official documentation reviewed:
- [Twilio Bangladesh SMS guidelines](https://www.twilio.com/en-us/guidelines/bd/sms)
- [Twilio Alphanumeric Sender IDs](https://www.twilio.com/docs/messaging/services/alphanumeric-sender-ids-in-messaging-services)
- [Twilio Messaging Services](https://www.twilio.com/docs/messaging/services)
- [Twilio Messages API](https://www.twilio.com/docs/messaging/api/message-resource)
- [Twilio outbound status callbacks](https://www.twilio.com/docs/messaging/guides/track-outbound-message-status)
- [Twilio webhook security](https://www.twilio.com/docs/usage/api-security-reference-guide/webhook)
- [Official `twilio-node` repository and supported Node.js versions](https://github.com/twilio/twilio-node)
- [Vonage country-specific SMS features](https://developer.vonage.com/en/messaging/sms/guides/country-specific-features) and [delivery receipts](https://developer.vonage.com/en/messaging/sms/guides/delivery-receipts)
- [Infobip sender and number guidance](https://www.infobip.com/docs/sms/get-started/senders-and-numbers) and [SMS delivery report quickstart](https://www.infobip.com/docs/developer-resources/quickstart)

### Twilio-specific findings and Bangladesh caveats
- Twilio's Bangladesh SMS guideline lists country code `+880`, states two-way SMS is unsupported, and says Sender ID registration is required for Grameenphone, Robi/Axiata, and Teletalk. It reports unregistered Sender IDs on those networks blocked from 2025-09-08. Twilio recommends a pre-registered alphanumeric sender for full country coverage; the guideline lists three weeks for international pre-registration. These are Twilio-published requirements, not proof that this project or any company Sender ID is approved.
- Twilio's same guideline says dynamic alphanumeric sender IDs are not supported on those three networks, though supported on the remaining Bangladesh networks; international pre-registration is supported for the named networks. Re-check the live guideline and actual account/route before enabling Bangladesh.
- Twilio documents alphanumeric senders as one-way, paid-account-only, limited to supported destination countries, and generally up to 11 characters. Recipients cannot reply directly; Twilio STOP keyword handling does not automatically stop alphanumeric sender traffic. The business must separately satisfy applicable consent and opt-out requirements.
- The Twilio Message API's initial response is not proof of delivery. Status callbacks are POSTed as `application/x-www-form-urlencoded`, and status changes include `sent`/`failed` and later `delivered`/`undelivered`; no callback is sent for the initial status. Map only verified status evidence into internal state.
- Twilio webhook validation requires the externally visible URL, `X-Twilio-Signature`, and the complete request parameters/body. Use Twilio's SDK validation helper, preserve the original form fields and reconstruct the external URL correctly behind Vercel/proxies. Twilio documents default Auth Token/HMAC-SHA1 and optional dedicated shared-key/HMAC-SHA256 configuration; verify SDK support before enabling the latter.
- The official `twilio-node` project lists Node.js 20, 22, and 24 as supported. Current project Node.js 24 is within that stated range. No SDK package is installed or selected in this evaluation.

### Provider credential boundary
- Credentials are read only by the server-side provider adapter from deployment environment variables; never expose them to the Next.js browser bundle or return/log their values.
- Twilio server-side variables: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and, if API-key authentication is chosen, `TWILIO_API_KEY_SID` and `TWILIO_API_KEY_SECRET`. Keep webhook signing/validation secrets separate when configured. These are names only; no values or credentials are assumed to exist.
- Equivalent provider-specific credentials for Vonage/Infobip remain adapter configuration, not fields in core SMS business logic.

## Webhook architecture
- Dedicated provider webhook routes.
- Preserve request content type and sufficient original data for provider-specific verification. Twilio status callbacks are URL-encoded form POSTs; a JSON-only webhook parser is insufficient.
- Reconstruct the externally visible HTTPS callback URL correctly when the API is behind Vercel or a reverse proxy; validate using the provider's official SDK helper where available.
- Signature or secret verification is mandatory in production.
- Verify provider timestamp and replay protections when the provider exposes them.
- Every webhook has an internal deduplication key or provider message/event key.
- Unknown providers or malformed payloads are rejected with no state mutation.
- Provider callbacks may be duplicated and can arrive out of order; apply idempotent and monotonic status transitions.

## Phase 1.5A implementation status (development/production separation & Super Admin CLI preparation)
- Owner confirmed `GLOBALMessage` (Atlas cloud, `NODE_ENV=development`) as the dedicated non-production development database; production must use a separate database/independent credentials and never `GLOBALMessage`. No live database connection, record read/write, collection/index change, migration, or account creation was performed in this phase; `.env` was not modified.
- `server/auth/config.js` now requires explicit matching `NODE_ENV`/`DATABASE_ENVIRONMENT` (`development`|`production`), validates MongoDB connection-string protocol/host and matching URI database path, applies secondary dev/prod name guards, and fails clearly on missing/unknown/cross-environment configuration without echoing credentials. `server/auth/auth.js` records one validated target and shares one MongoClient/database with Better Auth and readiness/session paths; `server/index.js` adds graceful shutdown. `.env.example` documents safe development/production separation without credentials.
- New CLI-only `server/scripts/setup-super-admin.js`: development-only, dry-run default, dedicated `SUPER_ADMIN_SETUP_*` variables, exact host/URI/database/replica-set validation, Better Auth `createUser` + Mongo adapter for Better Auth-compatible hashing/account creation, `--apply` explicit confirmation + password env (never logged/returned), refuses production pending separate approved procedure, no overwrite of existing accounts, idempotent no-op for existing same-email `super_admin`, and persistence verification. Legacy `bootstrap-super-admin.js` remains documented as legacy-admin promotion only. No account was created; script was tested only with fake clients and Better Auth in-memory adapter.
- Database-first development rules established: all persistent features use Express API + MongoDB (no frontend direct DB access), no production dependence on hardcoded mock data, previews clearly labelled, backend validation/authorization/indexes/failure handling, and no persistence claims until verified against MongoDB. Backend tests 93/93 pass (unit/fake/in-memory only). See D-026 and PROGRESS.md; live MongoDB verification remains pending explicit approval.

## Phase 1.4 implementation status (unified auth, public access, role navigation)
- Public pages `/`, `/features`, `/pricing`, `/about`, `/contact`, `/login`, `/signup` remain accessible to every auth state; authenticated visitors are not auto-redirected away. One `/login` page serves all three roles via Better Auth; destination role is resolved only from `GET /api/v1/admin/session` (`user`→`/user`, `admin`→`/admin`, `super_admin`→`/super-admin`); invalid/unsupported roles fail closed.
- Shared client session provider (`client/src/lib/auth-session.tsx`) fetches server-authoritative session data, applies expiry checks, refreshes on focus/visibility/storage events and expiry timer, and centralizes server-side-signout state updates. Public navbar, auth-page headers and dashboard profile menus show auth-aware content with accessible profile menus (name, email, role label, role-correct Dashboard/Home, settings, logout; Arrow/Home/End/Escape keyboard handling, outside-click close, mobile layouts).
- `client/src/proxy.ts` protects `/user`, `/admin`, `/super-admin` prefixes server-side by calling the backend session endpoint with request cookies: logged-out visitors redirect to `/login?redirect=<safe internal path>`; forbidden/error sessions fail closed; wrong valid roles redirect to their own dashboard. `client/src/lib/auth-route-policy.ts` validates allowed routes per role and sanitizes return URLs so malicious/cross-role/unknown targets never bypass restrictions. Backend `requireAuthenticated` explicitly rejects missing/malformed/expired session timestamps with 401; Better Auth remains the auth system (no JWT/new provider), permission matrix unchanged, no schema changes.
- Verification: backend 81/81, frontend unit 24/24, ESLint, TypeScript, production build 29 routes + Proxy; browser QA with temporary local mock API outside repo (original backend restored) covered logins/redirects, public access for all roles, profile menu, logout/session invalidation, route protection, safe return URLs, refresh/new-tab/expiry, and 1440×900/1280×800/768×1024/390×844 with no horizontal overflow or menu clipping. Live MongoDB not verified/connected. See D-025.

## Phase 1.3 implementation status (legacy invitation removal)
- Removed `server/invitations/` (repository/service/state machine/token/routes/rate-limiter/audit/redemption-recovery), all invitation endpoints (`/api/v1/invitations/*`, `/api/v1/admin/invitations*` now 404), invitation-specific tests/PoC/integration harnesses, invitation client token helper, and invitation-only `user-repository`/`client-identity` modules. Simplified signup gate to public registration only. Removed invitation env settings and legacy `invitations.manage` permission (active permission count 16). Readiness gate now checks only unique `user.email` and gates public sign-up (503 `SERVICE_UNAVAILABLE` + `Retry-After` until ready). Invitation DB collections are retained untouched (no drops/migrations). See D-024.

## Phase 1.2.1 implementation status (final permission matrix)
- Permission catalogue and frontend `ROLE_PERMISSIONS` now match the product-owner-confirmed matrix (D-023, as amended by Phase 1.3 removal of legacy `invitations.manage`): `user` = dashboard/reports viewing only; `admin` = operational SMS/contacts/groups/Sender IDs without any administrative permission; `super_admin` = all operational + administrative permissions (users, roles, status, settings, audit logs). Active roles remain exactly three; legacy roles fail closed. No new features/dashboards/endpoints were added; login/registration UI unchanged.

## Phase 1.2 implementation status (three-role migration)
- Active authorization roles are exactly `user`/`admin`/`super_admin` across Better Auth Admin ACL config, Express permissions/middleware, and frontend role helpers; legacy `operator`/`viewer` accounts must be migrated offline via `server/scripts/migrate-legacy-roles.js` (dry-run default, confirmation-gated, fake-fixture-tested only — never run against a live database in this phase). `ADMIN_EMAIL` authorization restriction removed. No dashboards/user-management/SMS features added.

## Phase 1.1 implementation status (public registration)
- Better Auth public sign-up is wired through the signup gate with server-forced `role:"user"`; `/signup` is a public registration form; login routes by server-resolved role to `/user`, `/admin`, `/super-admin` placeholder gates. Email verification is enabled only when an email adapter is configured. Full invitation-stack removal was completed in Phase 1.3; role migration, deactivation APIs, dashboard backend integrations, and Atlas persistence verification remain for later phases. See PROGRESS.md for exact test and unverified-status details.

## Master-plan target architecture (2026-12-19; supersedes invitation-only sections above where they conflict)
- **Registration:** public self-registration via Better Auth email/password (name/email/password, confirmation-checked client-side, policy enforced server-side), server-assigned default role `user`; any client-supplied role is rejected/ignored. The invitation redemption stack was removed in Phase 1.3 (D-024); historical decisions D-013…D-020 remain as records. The signup gate now applies only to the public `/sign-up/email` endpoint and forces `role:"user"` there while blocking all other creation paths.
- **Roles & routing:** exactly `user` / `admin` / `super_admin`, one per account, stored on the Better Auth user and re-fetched server-side per request. Login redirects by verified role (User/Admin/Super Admin dashboards); every dashboard route and API independently enforces authorization; deactivated accounts are rejected at sign-in and on protected requests with sessions revoked; unknown/missing roles deny by default; no redirect loops (single server session endpoint remains the source of truth, extended with `user` routing data).
- **Authorisation model:** explicit permission catalogue per role (user permissions are ownership-scoped operations on own resources; Admin gets platform-operation permissions without user management; Super Admin gets user/role/status/settings/audit). Legacy `operator`/`viewer` map to `user`; `ADMIN_EMAIL` transitional restriction is removed during migration after inventory.
- **Email verification:** conditional — required only when a tested provider adapter is configured (`requireEmailVerification` follows provider readiness); never claim delivery without a provider. Account *activation* (status) is enforced independently of verification.
- **Super Admin:** offline bootstrap only (existing script, hardened in Phase 1/2 as needed); user-management APIs are Super Admin-only with password-step-up for sensitive changes, last-active-Super-Admin invariant enforced in the same atomic update that changes role/status, and audit events for every change.

## Deployment architecture
- **Local-first now (master plan):** development runs Next.js and Express locally against MongoDB Atlas using a dedicated development database (e.g. `global_sms_development`), strictly separated from any production database. Deployment is deferred until the application is complete and locally tested, then hosting is chosen explicitly (Vercel-ready code from D-020 is retained as an option for the frontend and possibly the backend; do not assume the backend must run on Vercel).
- Two separate Vercel projects from this repository: Frontend project Root Directory `client` (Next.js), Backend project Root Directory `server` (Express). MongoDB Atlas holds all data. No `vercel.json` or `api/index.js` is used: current Vercel Express detection finds `index.js` importing `express` with a default-exported app, which is exactly `server/index.js` (`export default app`, `"type": "module"`). The local `app.listen` is guarded by a main-module check, so importing the module (serverless) never starts a duplicate listener, while `node index.js` locally still listens. Verified locally both ways; live Vercel detection is unverified until first Preview deployment.
- Set frontend `API_ORIGIN` to the backend origin for the `/api/*` rewrite; production builds fail if it is missing, malformed, or non-HTTPS. Browser requests traverse: browser → Frontend Vercel project (Next rewrite proxy) → Backend Vercel project (Express function). The rewrite forwards method, headers, and body; cookies are set through the proxy onto the frontend origin, which is why backend `FRONTEND_ORIGIN` and `BETTER_AUTH_URL` must be the same public frontend origin and CORS is exact-origin with credentials.
- Client-IP identity / custom invitation rate limiting: removed in Phase 1.3 with the legacy invitation endpoints and `server/auth/client-identity.js` (`TRUST_PLATFORM_CLIENT_IP` setting removed). Express `trust proxy` was never enabled; Better Auth's built-in database-backed rate limits remain active for auth endpoints and should be revisited if custom public rate limiting is added later.
- MongoDB client (`server/auth/auth.js`, module-level singleton reused across warm invocations) uses bounded serverless timeouts: serverSelection/connect/waitQueue 5s, socket 10s (`getMongoClientOptions`). Driver connectivity failures surface as generic `503 SERVICE_UNAVAILABLE` with `Retry-After: 5` from the Express error handler; internal detail is never exposed and auth rejections are not reclassified.
- Index readiness (M-7): `server/auth/readiness.js` polls `listIndexes` for the adapter-created unique `user.email` index (adapter creation is async and only logs failures), caches success per process, and resets on failure for retry. The Express public sign-up route calls it and fails closed with generic `503 SERVICE_UNAVAILABLE` + `Retry-After: 5` while not ready. Invitation-index checks were removed with the invitation system in Phase 1.3; retained `user_invitations`/`invitation_rate_limits` collections are legacy data only. During deployment verify `user` indexes; never drop/recreate indexes blindly.
- Node runtime: `engines.node: "24.x"` in both `server/package.json` and `client/package.json` pins the tested Node 24 line on Vercel (new projects otherwise default to 26.x). Vercel rolls minor/patch within the major.
- Vercel serverless function regions should be close to MongoDB and the SMS provider. [Official Vercel Express documentation](https://vercel.com/docs/frameworks/backend/express), [request headers](https://vercel.com/docs/headers/request-headers), [Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).

## Security boundaries
- Browser cannot access provider credentials or database connection strings.
- API requires authentication for SMS and configuration operations.
- Webhook routes require provider verification and are separate from admin routes.
- Audit events record actor, action, target, result, and timestamp.
- Secrets are environment variables; no credential is committed.

