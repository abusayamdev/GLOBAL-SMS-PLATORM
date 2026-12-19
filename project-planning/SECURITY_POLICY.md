# Security Policy

Status: Phase 1.5 live development login persistence verified against owner-approved `GLOBALMessage`; environment separation and secure CLI Super Admin setup prepared; public registration with three-role authorization active; production remains separate/unconfigured
Last updated: 2026-12-19

## Authentication
- Better Auth 1.7.31 secure session authentication with the MongoDB adapter.
- Use database-backed Better Auth sessions and HTTP-only secure cookies; do not add a separate JWT authentication system or Better Auth JWT plugin at this stage.
- Email/password sign-in and public self-registration are enabled. Every public registration receives the server-assigned `user` role; privileged fields are rejected. Email verification is required only when a configured provider adapter exists.
- Active roles are exactly `super_admin`, `admin`, and `user` with the explicit server-side permission catalogue. Only Super Admin has administrative permissions; Admin has operational permissions; User has dashboard/reports viewing only. Backend authorization is mandatory; frontend role checks are UX only.
- Only an existing Super Admin may manage users, account status, or role assignments. Admin cannot manage roles. Super Admin creation is exclusively through the offline/manual server-side CLI setup workflows; no public creation endpoint exists.
- Admin user-management HTTP routes remain blocked. Sessions use HTTP-only, `SameSite=Lax` cookies; `Secure` is enabled in production. Protected API routes verify the session, active/banned status, and role server-side.
- Better Auth sign-out is implemented; UI logout calls Better Auth sign-out and only updates/redirects after success (failures are shown). Live session revocation has not been verified against MongoDB.

### Phase 1.5A development/production separation and CLI Super Admin setup
- **Owner-approved development target:** the project owner explicitly designated `GLOBALMessage` as the dedicated non-production development database (2026-12-19). It is never the production database; production must use a separate database (for example `global_sms_production`), independent credentials, production environment values, and separately approved production setup procedures. The approval covers designation only, not destructive operations or automatic `.env` changes.
- **Environment safety validation:** `server/auth/config.js` requires `NODE_ENV` and `DATABASE_ENVIRONMENT` to be exactly `development` or `production` and to match; missing/unknown/mismatched combinations fail closed with no fallback. Missing `MONGODB_URI`/`MONGODB_DB_NAME` fails clearly. The MongoDB connection-string protocol/host is validated, a URI database path must match `MONGODB_DB_NAME`, and errors never print connection strings, passwords, tokens, or secrets. Name checks are secondary defense only: development rejects production-looking names, and production rejects `GLOBALMessage` and dev/demo/local/staging/poc/test database names.
- **Single target/lifecycle:** Better Auth's Mongo adapter and readiness/session paths share the single validated MongoDB database object; there is no fallback database. The server validates configuration before startup/listen, closes the HTTP server and MongoClient on SIGINT/SIGTERM when run directly, and keeps `/api/v1/health` as a liveness check (not a database-readiness claim). MongoDB connectivity failures remain generic controlled 503 responses without driver detail. No `.env` was modified; local activation requires the owner to add `DATABASE_ENVIRONMENT=development` (current `.env` lacks it and therefore fails closed until updated).
- **Initial Super Admin CLI:** new `server/scripts/setup-super-admin.js` is CLI-only, development-only, dry-run by default, and refuses production pending a separately approved production procedure. It uses dedicated `SUPER_ADMIN_SETUP_*` variables with no app-env fallback, exact allowed-host/URI-database and writable replica-set checks, owner-approved/development database name validation, explicit `--apply` confirmation, and `SUPER_ADMIN_SETUP_PASSWORD` only for apply (8–128 chars). It creates the account through Better Auth `createUser` + the Mongo adapter so password hashing and user/account records are Better Auth-compatible; passwords/secrets are never logged or returned; existing accounts are never overwritten; same-email existing `super_admin` is an idempotent no-op; other roles are refused. Legacy `bootstrap-super-admin.js` remains a legacy-admin promotion workflow only. Neither script was executed against MongoDB in Phase 1.5A; no Super Admin account exists as a result of this phase.
- **Database-first policy:** persistent features must go through the Express API to MongoDB; frontend never accesses MongoDB directly; no production feature may rely on hardcoded mock data; previews must be clearly labelled; validate input, enforce server authorization, use indexes/constraints, handle DB failures safely, and do not claim persistence until verified against the approved development database. No live DB connection/index/persistence evidence was produced in Phase 1.5A.

### Phase 1.5 live development login persistence verification (2026-12-19)
- After owner follow-up instruction to complete login end-to-end, added only `DATABASE_ENVIRONMENT=development` to local `server/.env` (no secret values printed or changed), restarted the local backend, and verified Better Auth against real Atlas development database `GLOBALMessage` (`development`, writable replica set).
- **Verified live:** Better Auth collections/indexes (`user` unique email, `session` unique token + userId index, `account` userId index, `verification` identifier index, `rateLimit` unique key); public `/signup` UI created `demo.user@example.test` with server-assigned `user` role and non-plaintext password hash; privileged role signup returned 400 `ROLE_NOT_ALLOWED`; duplicate email returned 422 safely; trusted Better Auth Admin CLI created `demo.admin@example.test` and `demo.superadmin@example.test` without overwriting the preserved pre-existing admin; real UI logins redirected `user`→`/user`, `admin`→`/admin`, `super_admin`→`/super-admin`; refresh/new-tab profile persistence worked; UI logout invalidated the DB session and protected `/user` redirected to `/login`; admin session DB record referenced the correct user with valid expiry, sign-out deleted it and old cookie returned 401; cross-role access was redirected (`admin`→`/admin` from `/super-admin`, `super_admin`→`/super-admin` from `/admin`). No passwords, hashes, tokens, or connection strings were printed. No destructive operations, collection drops, migrations, existing-role changes, or production access occurred.
- Demo account credentials remain in local gitignored `DEMO_ACCOUNTS.md` only (development-only; never production). Production setup, production credentials, and real email verification delivery remain unconfigured/unapproved.

### Phase 2 foundation: dynamic Super Admin user management & login metadata
- Only verified Super Admins (role `super_admin`, explicit `users.manage`, `requireSuperAdmin`) can list, block/unblock, or delete users. Admin and User roles receive 403; all mutating routes require the exact trusted frontend `Origin`. Better Auth built-in `/api/auth/admin/*` HTTP routes remain blocked.
- The list API returns safe account/session metadata only; passwords, password hashes, account IDs, session tokens, and secrets are never returned. Login metadata (`lastLoginAt`, `loginCount`) is recorded best-effort on Better Auth session creation via the documented database hook; failures never block authentication.
- Blocking/unblocking/deleting use Better Auth's documented Admin server API (`banUser`/`unbanUser`/`removeUser`) with forwarded session headers. Blocking sets banned state and revokes all active sessions; unblocking clears ban fields; deletion removes user, credential accounts, and sessions and is verified before success. No public privileged registration or bootstrap endpoint is introduced.
- Safety guards: self block/delete is forbidden (`CANNOT_MODIFY_SELF`); blocking or deleting the last active Super Admin is refused (`LAST_SUPER_ADMIN_PROTECTED`) to preserve offline-bootstrap continuity; block reasons are bounded to 200 chars; invalid IDs and missing users fail safely. Actions write best-effort `audit_events` (`USER_BLOCKED`, `USER_UNBLOCKED`, `USER_DELETED`) with actor/target IDs/emails/roles and request ID but no credentials/session tokens/hashes.
- Role changes are restricted to `user` ↔ `admin` through Better Auth `setRole` with Super Admin-only authorization; self changes, Super Admin role changes, unknown roles, and invalid current roles are rejected and audited (`USER_ROLE_CHANGED` with previous/new role). Audit logs are now readable through Super Admin-only `GET /api/v1/admin/audit-logs` and displayed in live `/super-admin/audit-logs`; no passwords/hashes/tokens are returned.
- Live verified against `GLOBALMessage`: real user list populated from MongoDB including login/session metadata; Super Admin UI block/unblock/delete and API promote/demote worked; temporary QA accounts deleted; demo.user restored active; existing real accounts preserved untouched; Audit Logs/Admins/Accounts pages show live MongoDB data. No destructive schema operations.

### Blocked-account support page (Phase 2 UX)
- Blocked accounts see a dedicated public `/account-blocked` page instead of a generic login error. Detection covers Better Auth `BANNED_USER`, API `ACCOUNT_BLOCKED`, and banned messages; server middleware returns `403 ACCOUNT_BLOCKED` for banned sessions, and Next proxy/dashboard/session refresh redirect blocked sessions to the same page. No authenticated profile or dashboard data is rendered on the blocked page.
- The page uses existing shadcn-style Card/Button/Badge components and is split into single-purpose commented files (`auth-errors.ts`, `support-contact.ts`, `support-contact-actions.tsx`, `blocked-account-card.tsx`, `account-blocked-view.tsx`, `account-blocked/page.tsx`) for easier future updates. It shows a `Contact Support` mailto button, the configured support email, and a Back to website action. Support inbox is configured via `NEXT_PUBLIC_SUPPORT_EMAIL`; the fallback `support@example.test` is a development placeholder and must be replaced before production launch. No passwords/session tokens are requested on the page.

### Phase 1.4 unified authentication, public access and role navigation
- Public pages `/`, `/features`, `/pricing`, `/about`, `/contact`, `/login`, `/signup` are accessible to logged-out visitors and authenticated users of every role; authenticated visitors are never automatically redirected away from public pages. Public navigation and footer links work for every role.
- One `/login` page serves `user`, `admin`, and `super_admin`. After login, the destination is resolved only from the server-authoritative `/api/v1/admin/session` response (`user`→`/user`, `admin`→`/admin`, `super_admin`→`/super-admin`). Unsupported/invalid roles and forbidden sessions fail closed with a safe error/access-denied state; browser-supplied roles, URL roles, local storage, or client state never authorize access.
- Next.js 16 `client/src/proxy.ts` enforces dashboard route protection server-side for `/user*`, `/admin*`, and `/super-admin*` by forwarding request cookies to the backend session endpoint. Logged-out requests redirect to `/login?redirect=<safe internal path>`; forbidden/error sessions redirect to safe login errors; valid roles requesting another role's dashboard are redirected to their own dashboard. A return URL is accepted only if it is an internal protected path and an allowed route for the authenticated role; external, protocol-relative, encoded-slash/backslash, fragment, malformed, cross-role, or unknown targets fall back to the role dashboard and can never bypass role restrictions.
- Shared client auth state (`AuthSessionProvider`) calls the server session endpoint, treats missing/malformed/past `expiresAt` as unauthenticated, refreshes on focus/visibility/cross-tab auth events, and updates the navbar/profile immediately on logout. Backend `requireAuthenticated` also explicitly rejects missing, malformed, or expired `session.expiresAt` with 401 `UNAUTHENTICATED`; Better Auth remains the session authority and no custom JWT was added.
- Public navbar and dashboard profile menus show the authenticated user's name, email, role label, role-correct Dashboard/Home link, supported settings link, and logout; they provide accessible labels, Arrow/Home/End/Escape keyboard support, outside-click close, and mobile layouts. Stale/expired sessions never display a profile.
- The approved three-role permission matrix is unchanged (16 active permissions). No `.env` changes, no new auth provider/JWT, and no unnecessary database schema changes were introduced. Phase 1.4 browser verification used a temporary local QA mock API (outside repo); live MongoDB persistence remains unverified.

### Phase 1.3 legacy invitation removal status
- The legacy invitation workflow has been removed from active code and routes: invitation management, validation, redemption, recovery, token hashing helpers, rate limiters, audit repository, client token helper, and invitation-specific tests/integration harnesses are deleted. All `/api/v1/invitations/*` and `/api/v1/admin/invitations*` endpoints now return 404 (tested).
- `server/auth/signup-gate.js` is public-registration-only: server-side validation of name/email/password, privileged fields (`role`, `banned`, `banReason`, `banExpires`, `emailVerified`) rejected (`ROLE_NOT_ALLOWED`), database hook forces `role:"user"` and safe defaults on `/sign-up/email` only, and non-signup creation paths (Admin `createUser`/internal) stay blocked.
- Removed legacy `invitations.manage` permission from backend/frontend catalogues and the Super Admin roles matrix row; the three-role permission matrix is otherwise unchanged. Removed invitation-only environment settings (`INVITATION_EXPIRATION_HOURS`, `INVITATION_REDEMPTION_LEASE_MINUTES`) and the now-unused `TRUST_PLATFORM_CLIENT_IP`/invitation client-identity rate limiting.
- Database readiness now checks only the unique `user.email` index and gates the public sign-up route fail-closed (`503 SERVICE_UNAVAILABLE` + `Retry-After: 5`). Invitation MongoDB collections are **not** dropped or migrated in this phase; legacy records are retained untouched for separate approved cleanup.
- Preserved: public registration/login/session behavior, Better Auth 1.7.31 configuration, offline Super Admin bootstrap, legacy role migration script, three-role authorization, and all dashboard designs. No JWT/Mongoose/Redis/new auth provider was introduced.
- Invitation sections below are retained as historical records (Phases 2.5–2.7.3, superseded by D-021/D-024) and must not be treated as active behavior.

### Phase 2.5 authorization implementation status
- `server/auth/role-permissions.js` defines only `super_admin`, `admin`, `operator`, and `viewer`, plus an explicit permission catalogue. Unknown roles/permissions and role arrays are denied. Viewer message-content and recipient-PII permissions are separate and not granted.
- `server/auth/authorization-middleware.js` implements verified-session, permission, Super Admin, trusted-origin, session-age, and password-reverification checks. Phase 2.5 added `GET /api/v1/admin/session`; Phase 2.6 added Super Admin invitation management and public rate-limited token validation. User/role/status APIs and account redemption remain unimplemented.
- Better Auth custom ACL roles use `viewer` as the default and `super_admin` as the sole plugin admin role. `adminUserIds` is not configured, and the built-in `/api/auth/admin/*` routes remain blocked.
- The frontend permission helpers and session gate control route/navigation visibility only. They are not authorization and do not replace backend checks.
- The offline `server/scripts/bootstrap-super-admin.js` script defaults to dry-run. A write requires `--apply`, explicit dedicated target/host/database/replica-set settings, and explicit non-production confirmation; it rejects a target host matching the application Mongo host and requires the verified active legacy Admin account. It uses a MongoDB transaction for role/governance/audit writes, but it has not been run against a database.
- `ADMIN_EMAIL` migration is deliberately conservative: no user was promoted, and no existing restriction was silently removed. The legacy setting remains required by server config and gates only the `admin` role. The bootstrap target must match it when configured.
- The last-active-Super-Admin helper fails closed in unit tests, but no role/status endpoint or database-level concurrent guard is implemented. The bootstrap's governance record is only a bootstrap mechanism, not proof of the ongoing invariant.
- Fresh-session checks use session creation age with a five-minute setting. They do not prove a password challenge; no sensitive role-change route is present or wired to this helper.

## Invitation and user-management requirements (historical; invitation workflow removed in Phase 1.3)
- Generate invitation secrets with a cryptographically secure random source; bind each invitation to a normalized email and an explicitly authorized role.
- Store only a one-way hash of the token. Reject invalid, expired, revoked, already-consumed, or email-mismatched invitations.
- Consume an invitation atomically with account creation so concurrent or replayed requests cannot create multiple accounts.
- Only Super Admin may create/revoke invitations, change roles, or activate/deactivate accounts. Never accept role authority from the invitee or trust a client-side role check.
- No user, including a Super Admin, may change their own role. Only an existing Super Admin may assign another user's role, including granting Super Admin. Prevent concurrent removal/demotion of the last active Super Admin with a serialized/atomic database operation.
- Account deactivation must revoke active sessions. Record invitations, role changes, activation/deactivation, and bootstrap actions in persistent audit history.
- Better Auth custom access control can define custom roles. Its default `admin` role has broad user-management permissions; the target implementation must explicitly define and test the Super Admin/Admin permission boundary.
- Better Auth Organization invitations are organization-scoped and their normal acceptance flow requires a signed-in user whose email matches the invitation. Do not treat that plugin alone as the approved account-registration/token-hashing solution.

## Approved role and access-control requirements
- Roles are exactly `super_admin`, `admin`, `operator`, and `viewer`; each user has exactly one assigned role. Permissions are explicit, not inherited from role names.
- Only an existing `super_admin` may manage users/invitations or assign/change roles, including granting `super_admin`. Require fresh authentication for sensitive privilege changes.
- `admin` manages SMS operations, contacts/groups, Sender IDs, messages, and reports, but no users, roles, or Super Admin accounts. `operator` may send SMS, view permitted history, and use approved contacts/groups without editing them; it cannot manage users/settings. `viewer` is read-only, cannot send or modify data, and is denied message content and recipient PII by default.
- Backend permission checks are mandatory for every route. Frontend navigation/route visibility follows permissions but is not an authorization boundary.
- Never return database credentials, provider secrets, raw invitation tokens, or token hashes in user-management responses or UI, except the temporary one-time create/resend URL returned to the authorized Super Admin with no-store controls. “Full platform access” does not include revealing server secrets.
- Do not use Better Auth's default `admin` permissions as the complete platform authorization model. Custom role compatibility must be verified against the installed Better Auth version; keep built-in user-management HTTP routes blocked until each exposed route is deliberately Super Admin-protected.
- Account deactivation must block future login and revoke active sessions. Better Auth's documented `banUser` provides those effects, but its exact use as the platform's deactivation state requires implementation verification. Reactivation is Super Admin-only and audited.

### Phase 1.2.1 approved permission matrix (product-owner confirmed)
- `user`: Dashboard and Reports viewing only (`dashboard.read`, `reports.read`). No SMS sending, no contacts/contact-groups/Sender-IDs management, no admin/super-admin APIs, no account/role management.
- `admin`: Dashboard/Reports viewing plus operational SMS permissions (`messages.send`, message read/content/PII, `contacts.read/manage`, `contact_groups.read/manage`, `sender_ids.use/manage`). Denied all administrative permissions (`users.manage`, `roles.assign`, `settings.manage`, `audit_logs.read`) and cannot change roles or access Super Admin APIs.
- `super_admin`: all operational and administrative permissions (user viewing, role promote/demote, account status, settings, audit logs). Creation remains offline-bootstrap-only; no public create-Super-Admin permission/endpoint; last-active-Super-Admin protection preserved. (Phase 1.3 removed the legacy `invitations.manage` permission together with the invitation system, leaving 16 active permissions.)
- Frontend `ROLE_PERMISSIONS` mirrors the backend matrix for UI/navigation visibility only and is asserted equal to backend permissions in client tests; backend middleware remains the authorization boundary and enforces session, active status, server role, and permission.

### Phase 1.2 three-role implementation status
- Active roles are exactly `super_admin`, `admin`, and `user`. Legacy `operator`/`viewer` values fail closed in backend and frontend until accounts are migrated. Backend authorization checks authentication, account status (banned), verified-role membership, and explicit permission; no client-supplied role is trusted.
- Admin holds operational permissions only and cannot access Super Admin management permissions (`users.manage`, `roles.assign`, `settings.manage`, `audit_logs.read`); Super Admin retains the complete explicit catalogue and offline-only bootstrap; user is default for public registration with dashboard/reports viewing only. (Legacy `invitations.manage` was removed in Phase 1.3.)
- The transitional `ADMIN_EMAIL` authorization restriction was removed: admin authorization is role-based, never email-based, and no role is granted or elevated by email address. The offline bootstrap still accepts `ADMIN_EMAIL` as an optional target pin.
- Legacy role migration (`server/scripts/migrate-legacy-roles.js`) is offline, dry-run by default, confirmation-gated, guarded to non-production replica-set targets, idempotent, and only sets `role:"user"` on `operator`/`viewer` users. It has not been executed against any database; live migration requires separate approval and a backup/rollback of original roles.

### Phase 1.1 public registration implementation status
- Public registration through Better Auth sign-up is enabled behind the existing gate (fail-closed default remains `disableSignUp:true` when gate hooks are absent). Server-side validation: name trimmed 1–100, email format/length, password 8–128; privileged fields (`role`, `banned`, `banReason`, `banExpires`, `emailVerified`) are rejected with 400 `ROLE_NOT_ALLOWED` before account creation; the database hook forces `role:"user"` and safe defaults on the sign-up endpoint only. Admin plugin server/HTTP `createUser` remains blocked; no role escalation path via registration. `user` temporarily has read-only viewer-equivalent permissions until Phase 1.2 defines ownership-scoped permissions. Email verification is conditional on a configured provider; without one accounts sign in unverified and no email is claimed sent; banned accounts are still rejected. Registration/login/session persistence has been verified only with Better Auth's in-memory adapter plus unit tests — no live MongoDB persistence has been verified yet.

### Master-plan security deltas (2026-12-19; supersede invitation-only requirements below for new work)
- Public registration abuse controls replace invitation possession controls: MongoDB-backed registration/login rate limits by client identity (and token digest where applicable), duplicate-email handling without account enumeration beyond generic errors, strict body allowlists (role/status/ownership fields from clients are rejected), and server-assigned default role `user`.
- Ownership is a security boundary: every user-owned query filters by the authenticated owner from the server session; forged IDs return not-found/forbidden without leaking existence across users.
- Deactivation is security-critical: set inactive/banned state and delete the user's sessions atomically-as-possible, verify revocation before success, reject sign-in for deactivated accounts, and re-check account status on every protected request (never trust stale frontend role/session data).
- Role changes are Super Admin-only, step-up authenticated, last-active-Super-Admin-safe under concurrency, and audit-logged; Admins have no pathway to role/status endpoints (route-level 403 + permission middleware, tested).
- Email verification is enforced only when a tested provider exists; activation status is enforced independently so unconfigured email never silently blocks or silently passes as “verified.”

## Approved invitation requirements (historical; superseded by D-021 and removed in Phase 1.3 / D-024)
- Generate at least 256 bits of cryptographically secure randomness; store only a one-way hash. Bind invitations to normalized email and assigned role.
- Default expiry is 48 hours and configurable. Resending invalidates the previous token. Redemption is single-use and atomic; email verification remains required.
- Persist only token hashes; never log raw tokens or expose token hashes, and never put either in audit data. The temporary Phase 2.6 delivery response is the only raw-token disclosure: create/resend returns the URL once to the authorized Super Admin with `Cache-Control: no-store`; public self-registration stays disabled, and no redemption route exists.
- Rate-limit token validation and redemption. Reject missing, invalid, expired, revoked, consumed, and email-mismatched invitations without disclosing sensitive invitation/account state.
- Do not assume a Better Auth sign-up hook makes invitation consumption atomic. Verify a supported approach while `disableSignUp` remains secure before implementation.

### Phase 2.6 invitation implementation status (historical; removed in Phase 1.3)
- The MongoDB Native Driver service/repository and Express routes implement create, list, resend, revoke, and non-consuming token validation under `/api/v1`. Management routes require a verified Super Admin session and `invitations.manage`; create/resend additionally call Better Auth 1.7.31's server-scoped `auth.api.verifyPassword` with current request headers.
- Tokens use 32 bytes from the cryptographic random source; only SHA-256 token hashes are persisted. Resend atomically rotates the hash and expiry using a state-version compare-and-set. A unique partial index is intended to enforce one active invitation per normalized email. No actual MongoDB indexes or writes have been verified.
- Invitation state transitions are explicit and fail closed. Create/resend/revoke use required idempotency keys; rate limits are Mongo-backed (admin reads 60/minute, sensitive mutations 5/minute, public validation 10/minute) and fail closed. Rate-limit identities are hashed before persistence.
- Create/resend return a trusted-origin URL fragment one time to the authorized Super Admin using `Cache-Control: no-store`; no email is sent. The URL/token is not returned by listing or validation. Manual secure delivery is temporary until a provider is approved.
- Invitation audit records are persisted to the configured audit collection with idempotent event IDs and an allowlist of action/outcome/metadata fields. They include actor, invitation ID, role, request ID, timestamp, and outcome; raw tokens, token hashes, passwords, cookies, and secrets are excluded. Invitation and audit writes are not transactionally atomic. Create/resend attempt to revoke an unexposed token if audit/operation completion fails; a failed compensation or revoke audit write still needs reconciliation.
- No invitation account creation, redemption endpoint, email delivery, or public signup was added. The isolated Phase 2.6 suite passes 22/22. The replica-set integration test was skipped because no explicit disposable test configuration was supplied; no MongoDB connection/write is claimed.

### Phase 2.7 invitation redemption implementation status (historical; removed in Phase 1.3)
- Signup gate (three fail-closed layers): Express blocks direct HTTP `POST /api/auth/sign-up/email` with 404; Better Auth `hooks.before` requires a live reservation context with matching email and no `role`/`banned`/`emailVerified` body fields; `databaseHooks.user.create.before` re-reads the invitation and forces the invitation role with `banned:false`, `emailVerified:false`, returning `false` (no user) for missing/expired/mismatched reservations. `disableSignUp` is relaxed only when this gate is configured; otherwise it stays `true`. A session-create database hook rejects unverified/banned users, and protected-route middleware now also rejects banned accounts on every request.
- Redemption: pre-reservation duplicate-email and verified-Super-Admin-creator checks; atomic lease-bound reservation; Better Auth password hashing and 8–128 policy; account record verified by ID (defeats Better Auth's synthetic duplicate response); verification dispatched only through the configured adapter. Missing provider configuration rejects with 503 before reservation. No session, cookie, or Better Auth response header is forwarded to the client.
- Replay/brute-force: single-use compare-and-set claim, hashed idempotency key (same-key replay after consumption returns verification-pending without a second account; different key is rejected), public validation 10/min and redemption 5/min (hashed IP buckets, fail-closed), strict body allowlists (email/role tampering fields → 400), exact-Origin checks, `Cache-Control: no-store` on all invitation responses including errors.
- Recovery: stale leases and uncertain outcomes become `recovery_required`; only the password-reverified Super Admin recovery endpoint resolves them, after proving account ownership/creation time from user records. Recovery never deletes accounts, never resets to `pending`, and a recorded-account role/email mismatch stays unresolved (409) for manual investigation. Audit events for consumption/recovery use the existing allowlist; passwords, raw tokens, verification tokens/URLs, cookies, and secrets are never logged, persisted, or returned (unit-tested redaction).
- Email provider configuration required before production signup: implement a provider adapter behind `server/auth/email-verification.js` (resolve only on provider acceptance, reject otherwise, never log URL/token), select it with `EMAIL_PROVIDER=<provider>`, and supply that provider's server-side credentials/settings as environment variables only (typical: API key/secret, verified From identity/address, provider endpoint/region). No specific provider or credential names are approved yet; do not invent them. `EMAIL_PROVIDER=mock` is accepted only outside production for tests/local development and is ignored (unconfigured) in production.
- Residual risks: gate correctness relies on documented hooks + AsyncLocalStorage in pinned Better Auth 1.7.31 (unit-tested, not live-verified); user/invitation/audit writes are not cross-collection atomic; a creation racing exactly at lease-expiry revocation could in principle insert after the gate check (hook and insert are adjacent; 10-minute default lease makes this a narrow operational window) and would surface via the recorded/lookup evidence in recovery; Better Auth's generic duplicate response is mitigated by pre-checks plus real-record verification but a bootstrap/offline write racing redemption would divert to `recovery_required`.

### Phase 2.7.3 deployment reliability implementation status
- Client identity (M-3, historical/removed with invitation rate limiting in Phase 1.3): public rate limiting previously used socket identity and invitation token-digest buckets via MongoDB-backed invitation rate limiters. Those invitation limiters/client-identity resolver were removed with the legacy invitation endpoints; Better Auth's built-in database-backed rate limits for auth endpoints remain active.
- Database readiness (M-7): `server/auth/readiness.js` polls `listIndexes` for the unique `user.email` index (the Better Auth MongoDB adapter creates indexes asynchronously and logs failures), caches success, resets on failure, and now gates the public sign-up route fail-closed (`503 SERVICE_UNAVAILABLE` + `Retry-After: 5`) until the index is verified. It never drops or recreates indexes. Invitation index checks were removed with the legacy system in Phase 1.3.
- Serverless timeouts (M-8): MongoDB client timeouts are bounded (5s selection/connect/wait-queue, 10s socket) so database outages become controlled generic 503s with `Retry-After` instead of hanging until platform timeout or leaking driver detail as 500s.
- Entrypoint (M-4): the backend relies on current Vercel Express detection (`server/index.js` default export, guarded local listener) with Backend Root Directory `server`; no compatibility shim files were added. Live Vercel detection, header forwarding through the Next rewrite, and cookie behavior remain Preview-verification items, not claims.

## Phase 2.3 compatibility findings — implementation pending
- Better Auth 1.7.31's normal email sign-up endpoint explicitly rejects requests when `disableSignUp` is true. Preserve this setting. The Admin plugin's server-side `createUser` operation can create a password credential but is a privileged server API, is not invitation-aware, and does not send verification mail; never expose it directly over HTTP.
- The Better Auth Admin plugin supports custom access-control roles, but its default `admin` role has broad user/session powers and a configured `adminUserIds` entry bypasses permission checks. Keep that list empty, define explicit roles, and keep built-in `/api/auth/admin/*` routes blocked.
- The Admin role setter accepts multiple role values. Application routes must enforce one scalar role from the approved allowlist; do not trust roles supplied by an invitee, browser, or invitation request body.
- The pinned Mongo adapter supports `withTransaction()` when configured with the existing MongoDB client. The invitation consume, user+credential creation, and audit write must share that transaction. Verify this exact custom endpoint/adapter integration; a hook or separate native-driver write does not prove atomicity.
- With `requireEmailVerification: true`, Better Auth's email `signUpEmail` flow does not create a session at account creation. The approved target must not authenticate an unverified invitee. Decide whether successful verification auto-signs-in or requires a fresh explicit sign-in.
- Better Auth freshness is defined by the session's creation time within `session.freshAge`; it does not by itself prove a new password challenge. Sensitive Super Admin operations need a server-enforced step-up/reauthentication policy, with its mechanism and short validity window specified and tested.
- In Better Auth 1.7.31, `banUser` updates ban fields and deletes sessions in separate adapter calls. Require atomic status/session revocation or a fail-closed active-state check on every protected API; keep session cookie caching disabled if immediate revocation is required.
- Never put invitation tokens in query strings, logs, audit events, analytics, local storage, or error responses. If a link is used, deliver the token in a fragment, remove it from browser history immediately, and submit it once in a same-origin HTTPS request body.

## Phase 2.4 transaction PoC status
- The isolated harness under `server/tests/poc/atomic-invitation-transaction.js` uses Better Auth 1.7.31's server-side `auth.api.createUser` while public `signUpEmail` remains disabled. Its intended transaction composes invitation state change, Better Auth user/credential creation, and audit insertion through the MongoDB adapter's active transaction context.
- The harness depends on internal, undocumented `@better-auth/core/context` helpers (`runWithTransaction` and `getCurrentAdapter`). This is version-coupled and must not silently become a production dependency; a live pass would prove behavior only for the installed versions, not create a stable API contract.
- Before Better Auth initialization, it requires explicit PoC-only environment values, a test-prefixed database name, exact host pin, explicit write opt-in and disposable-database confirmation, and a `hello` response matching the expected writable replica set. It does not load environment files or use application `MONGODB_URI` as a connection fallback. It never prints URI values or credentials and does not remove test data.
- The harness has not connected to MongoDB: all dedicated PoC configuration variables are absent. Syntax and the fail-closed missing-configuration preflight passed; the existing backend suite passed 11/11 using `node --test` because `pnpm` was unavailable on PATH. No rollback, concurrent-redemption, retry, or database transaction claim is verified. Do not enable invitation registration or treat this design as production-ready.
- Once a disposable replica set is configured, run from `server/` with `node tests/poc/atomic-invitation-transaction.js`. The expected outcome must be captured from actual replica-set execution; mocked or source-only results do not satisfy the transaction requirement.

## API protection
- Protected send and configuration routes require valid admin sessions.
- CORS allows only the configured frontend origin with credentials.
- Better Auth validates trusted origins; state-changing admin API requests require the exact frontend `Origin`.
- Better Auth's database-backed rate limiter applies a stricter per-IP rule to email sign-in. Send and webhook rate limits remain future implementation requirements.
- Invitation endpoints have separate MongoDB-backed fixed-window rate limits; trusted proxy/IP derivation has not been verified in a deployed environment.
- Express JSON request bodies are limited to 100 KB; explicit request timeouts remain pending.
- Server-generated request IDs support API response traceability. Invitation audit events are implemented; general authentication, role/account, and operational audit logging remains unimplemented.

## Input validation
- Native JavaScript validators are used; no Zod/Joi/ORM validation dependency is approved.
- Recipient numbers are validated and normalized to E.164.
- Country and Sender ID combinations are independently authorized.
- Message encoding and segment count are calculated before submission.
- Object IDs are validated before database queries.
- Provider payloads are schema-checked before normalization.

## Secrets management
- MongoDB URI, database name, Better Auth secret, frontend/auth origins, and configured administrator identity are environment configuration; provider credentials and webhook secrets remain environment variables for their later implementation.
- Secret values are not logged or returned in API responses.
- Separate development, staging, and production values are recommended.
- Provider credential rotation must be possible without source changes.
- Keep server values in `server/.env` locally and deployment settings in the server environment. `server/.env.example` contains names/placeholders only; an existing `.env` must not be overwritten. `client/.env.example` documents the private `API_ORIGIN` rewrite target.
- The frontend and backend must use the same public frontend origin for `BETTER_AUTH_URL` and `FRONTEND_ORIGIN`. The frontend rewrite keeps browser auth requests same-origin; production builds require an HTTPS `API_ORIGIN` and backend origins must also use HTTPS.
- Twilio credentials are server-only deployment environment variables: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`; if API-key authentication is chosen, `TWILIO_API_KEY_SID` and `TWILIO_API_KEY_SECRET`. Do not commit values or expose them to frontend code. Credentials have not been configured.
- For authentication verification, use a dedicated disposable Atlas staging database with no production user data, a least-privilege database user, and restricted network access. Set `MONGODB_URI` and `MONGODB_DB_NAME` only to that database. Generate `BETTER_AUTH_SECRET` with a password manager or cryptographic generator (at least 32 bytes) and enter it directly in a secret-safe local/deployment settings store; never paste or log it. Set `BETTER_AUTH_URL` and `FRONTEND_ORIGIN` to the exact same frontend origin (the local example uses `http://localhost:3000`; production must use HTTPS). In production, set the client's `API_ORIGIN` to the Express API origin. Do not overwrite an existing `.env` file.
- Better Auth may create authentication indexes/collections when its server module initializes. Do not start it against a database that has not been confirmed as isolated staging.

## Webhook security
- Production webhooks require signature verification or provider-verified mutual transport controls.
- Retain exact raw body until verification completes.
- Enforce timestamp/replay rules when available.
- Use constant-time signature comparison.
- Deduplicate provider event keys.
- Unmatched or unknown provider message IDs are retained but do not create a message.
- For Twilio, validate `X-Twilio-Signature` using the official Node.js SDK helper, the configured Auth Token (default signature mode), and the externally visible full callback URL plus all received form parameters. Do not parse and discard fields before validation.
- Twilio documents an optional dedicated shared key/HMAC-SHA256 mode; do not enable it until the selected SDK version is verified to support that mode.
- Twilio retries can produce duplicate callbacks. Deduplicate using provider/message/status event data and make status transitions idempotent; avoid relying on a single unique event identifier where Twilio does not provide one.

## Audit logging
- Invitation audit-event persistence is implemented for Phase 2.6 only. General authentication, role/account-status, bootstrap, and SMS operational audit workflows and retention enforcement remain unimplemented; the following are requirements for those workflows.
- Log admin authentication, send attempts, send results, Sender ID changes, and configuration changes.
- Log invitation creation/revocation, account activation/deactivation, role changes (previous and new role), and initial Super Admin provisioning.
- Log Super Admin grants and other privileged actions; require fresh authentication for sensitive role/privilege changes.
- Log request ID, actor, action, target, timestamp, and safe outcome metadata.
- Do not log raw recipient numbers, message text, passwords, raw invitation tokens, credentials, or full provider secrets.
- Hash recipient identifiers for operational correlation where possible.
- Use a configurable one-year initial retention target for audit events; legal/regulatory requirements may override it. Do not hard-code irreversible deletion before retention/legal-hold behavior is designed.

## Data protection
- HTTPS for browser, API, database, and provider traffic.
- MongoDB least-privilege roles and restricted network access.
- Sensitive operational fields minimized.
- Exact message/recipient retention period requires approval.
- Backups are encrypted and access-controlled.

## Security testing
Required before production:
- Authentication and session tests.
- Admin authorization tests.
- Role-matrix tests for Super Admin, Admin, Operator, and Viewer, including denied role escalation and direct API calls.
- Invitation invalid/expired/revoked/replay/email-mismatch/concurrent-redemption tests, plus token/log redaction checks.
- Last-active-Super-Admin protection under concurrent role/deactivation changes.
- Send endpoint validation tests.
- Idempotency tests.
- Webhook signature, replay, and malformed payload tests.
- Injection and NoSQL injection tests.
- Secret and log redaction tests.
- Dependency and package review.
- Production configuration review.
- Live cookie/session, login/logout, MongoDB adapter, and deployment-origin verification after real environment configuration.

The Phase 2.5 isolated backend suite passed 31/31, covering role recognition/boundaries, fail-closed middleware, role tampering, Admin escalation denial, blocked Better Auth admin routes, origin checks, auth configuration, last-Super-Admin helper behavior, and bootstrap preflight/dry-run behavior. Phase 2.6 invitation unit/API tests passed 22/22. These results do not verify live credentials, cookie issuance, database-backed sessions, bootstrap writes, MongoDB indexes/concurrency/rate limits, or invitation integration against a replica set. No MongoDB was contacted and no bootstrap write was made.

## Incident response
- Disable affected provider credential or Sender ID configuration.
- Revoke active admin sessions if credential compromise is suspected.
- Investigate audit events and delivery receipts.
- Rotate secrets and review external access.
- Record root cause and corrective action.

