# Security Policy

Status: Phase 2.4 isolated transaction harness prepared; live transaction verification blocked
Last updated: 2026-12-19

## Authentication
- Better Auth secure session authentication with the MongoDB adapter.
- Use database-backed Better Auth sessions and HTTP-only secure cookies; do not add a separate JWT authentication system or Better Auth JWT plugin at this stage.
- Email/password sign-in is enabled; public registration is disabled and email verification is required.
- Current code still authorizes only the Better Auth `admin` role whose verified email exactly matches server-only `ADMIN_EMAIL`. This is the superseded single-admin implementation, not the approved target authorization model.
- The approved target is role-based: only Super Admin may manage users, invitations, account status, or role assignments. Admin must not receive Super Admin user-management permissions. Backend authorization is mandatory; frontend role checks are UX only.
- Public sign-up remains disabled. The `/signup` page is informational and does not create accounts or redeem invitations. Do not enable a public sign-up endpoint until server-side invitation validation and atomic single-use handling are implemented and reviewed.
- Admin user-management HTTP routes remain blocked. The existing CLI command that provisions role `admin` is not a Super Admin bootstrap process and must not be used for the new role model.
- Sessions use HTTP-only, `SameSite=Lax` cookies; `Secure` is enabled in production. Protected API routes verify the session and role server-side.
- Better Auth sign-out is implemented; live session revocation has not been verified against MongoDB.

## Invitation and user-management requirements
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
- Never return database credentials, provider secrets, raw invitation tokens, or token hashes in user-management responses or UI. “Full platform access” does not include revealing server secrets.
- Do not use Better Auth's default `admin` permissions as the complete platform authorization model. Custom role compatibility must be verified against the installed Better Auth version; keep built-in user-management HTTP routes blocked until each exposed route is deliberately Super Admin-protected.
- Account deactivation must block future login and revoke active sessions. Better Auth's documented `banUser` provides those effects, but its exact use as the platform's deactivation state requires implementation verification. Reactivation is Super Admin-only and audited.

## Approved invitation requirements
- Generate at least 256 bits of cryptographically secure randomness; store only a one-way hash. Bind invitations to normalized email and assigned role.
- Default expiry is 48 hours and configurable. Resending invalidates the previous token. Redemption is single-use and atomic; email verification remains required.
- Never log or audit raw tokens. Public self-registration stays disabled; only valid invitation redemption may create an account.
- Rate-limit token validation and redemption. Reject missing, invalid, expired, revoked, consumed, and email-mismatched invitations without disclosing sensitive invitation/account state.
- Do not assume a Better Auth sign-up hook makes invitation consumption atomic. Verify a supported approach while `disableSignUp` remains secure before implementation.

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
- Express JSON request bodies are limited to 100 KB; explicit request timeouts remain pending.
- Server-generated request IDs support API response traceability. Persistent audit logging is not implemented.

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
- Persistent authentication and operational audit-event storage is not implemented; the following are requirements for the platform implementation.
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

The current isolated backend tests verify the existing single-admin role/email/verification checks, blocked admin-management routes, origin handling, and auth configuration; they do not verify the approved four-role matrix or invitation workflow. Frontend lint, TypeScript, and production build pass. Real credentials, cookie issuance, database-backed sessions, Super Admin bootstrap, invitation replay/expiry/revocation, and live authorization remain unverified.

## Incident response
- Disable affected provider credential or Sender ID configuration.
- Revoke active admin sessions if credential compromise is suspected.
- Investigate audit events and delivery receipts.
- Rotate secrets and review external access.
- Record root cause and corrective action.

