# API Specification

Status: Phase 3 adds live owner-scoped SMS Core APIs (mock/Twilio provider boundary, send/history/details, safe Super Admin provider readiness), Contacts & Contact Groups CRUD APIs, self-service account settings APIs (profile, preferences, password, sessions, ImgBB profile photo), and Sender ID request/review APIs; active APIs also include Better Auth authentication/session routes, `GET /api/v1/health` (liveness only), `GET /api/v1/admin/session`, and implemented Super Admin user-management APIs; legacy invitation endpoints remain removed (404); reporting APIs remain unimplemented
Last updated: 2026-12-20

## API conventions
- Base path: `/api/v1`
- JSON request and response bodies.
- Standard HTTP status codes.
- UTC ISO 8601 timestamps.
- CORS limited to the exact `FRONTEND_ORIGIN` and credentials are enabled. Browser requests use the frontend's same-origin `/api/*` rewrite.
- Authentication endpoints use Better Auth's database-backed rate limiter; admin send and other sensitive endpoints require server-side rate limiting when implemented.

## Versioning
Initial and future breaking changes use `/api/v1`. Additive fields do not change the version. An endpoint is deprecated only with a documented sunset period.

## Authentication
- Better Auth session cookie for `/api/v1/admin/*`.
- 401 for no valid session, including missing/malformed/expired session expiry timestamps (explicit fail-closed check in `requireAuthenticated`). The Next.js `client/src/proxy.ts` server-side route gate calls `GET /api/v1/admin/session` with request cookies to protect dashboard routes and enforce role-based redirection/return-URL safety; public pages are never gated by this proxy. If the session endpoint is temporarily unavailable (5xx/network/timeout), the proxy rewrites the requested dashboard URL to the internal `/session-unavailable` retry view at the same browser URL (the view validates the still-visible same-role pathname/search on retry) instead of redirecting to `/login` or the home page; dashboard content is not rendered until the session verifies.
- 403 for authenticated users without the required explicit permission or with an unsupported/missing/banned legacy role. A blocked/banned account returns `403` with error code `ACCOUNT_BLOCKED` and message `This account has been blocked`; Better Auth sign-in for banned accounts returns `BANNED_USER`. The client redirects both to public `/account-blocked`, which shows support contact options and no authenticated profile.
- The implemented `GET /api/v1/admin/session` requires a verified Better Auth session (when an email provider is configured) and `dashboard.read`; the stored role must be exactly one of `super_admin`, `admin`, or `user` (Phase 1.2; legacy `operator`/`viewer` fail closed until migration). The `ADMIN_EMAIL` restriction was removed in Phase 1.2: admin authorization is role-based only.
- `server/auth/authorization-middleware.js` provides reusable server-side session, permission, Super Admin, trusted-origin, fresh-session-age, and password-reverification middleware. The legacy `invitations.manage` permission and all invitation endpoints were removed in Phase 1.3. User/role/status and SMS operational endpoints remain unimplemented.
- Public registration uses Better Auth's `POST /api/auth/sign-up/email` with the signup gate (`disableSignUp` stays `true` when the gate hooks are not configured). The gate validates name/email/password server-side, rejects privileged fields, forces `role:"user"` and safe defaults on that endpoint only, and blocks all other account-creation paths (Admin `createUser`/internal callers). The public sign-up route additionally checks unique `user.email` index readiness and returns 503 `SERVICE_UNAVAILABLE` with `Retry-After: 5` while not ready.
- Email verification is required only when a configured provider adapter exists. With no provider, accounts are created unverified and may sign in; no verification email is claimed as sent. With a provider configured, verification is required and no sign-up session is created (`autoSignIn:false`), with explicit sign-in after verification (`autoSignInAfterVerification:false`).
- Cookie-authenticated state-changing `/api/v1/admin/*` requests require the exact configured frontend `Origin`. Better Auth validates trusted origins on its authentication endpoints.

## Implemented authentication endpoints

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | `/api/auth/sign-in/email` | Email/password sign-in | Public; rate-limited |
| GET | `/api/auth/get-session` | Retrieve the current Better Auth session | Public session lookup |
| POST | `/api/auth/sign-out` | Revoke the current session | Authenticated session |
| POST | `/api/auth/sign-up/email` | Public registration (Phase 1.1) | Public; rate-limited; name/email/password validated server-side; privileged fields rejected (400 `ROLE_NOT_ALLOWED`); server forces `role:"user"`, `banned:false`, `emailVerified:false`; invitations not required |
| GET | `/api/v1/admin/session` | Verify session and return safe role/capability data | Authenticated active user with a valid three-role permission (`dashboard.read`) |

Better Auth's `/api/auth/admin/*` user-management routes are blocked at the Express boundary. The admin-session endpoint returns 401 without a session; 403 for an unverified user when verification is required, invalid/missing/multiple/legacy role, banned account, or missing permission; and only safe user fields, the stored role, explicit permission identifiers, and session expiry on success. The offline Super Admin bootstrap script is not an HTTP endpoint and has not been executed.

### Implemented Super Admin user-management API (Phase 2 foundation)
All routes require a verified active Super Admin session (`super_admin`, explicit `users.manage` permission, `requireSuperAdmin`). State-changing requests require the exact configured frontend `Origin`. Safe fields only; passwords, password hashes, account IDs, session tokens, and secrets are never returned.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/admin/users` | List registered users with role/status/emailVerified, joined/updated timestamps, `lastLoginAt`, `loginCount`, active session count, latest session timestamps, credential providers, and summary counts |
| POST | `/api/v1/admin/users/:userId/block` | Block a user via Better Auth `banUser` (sets `banned`/`banReason`, deletes active sessions), write `USER_BLOCKED` audit event; optional `{ reason }` ≤200 chars; idempotent if already blocked |
| POST | `/api/v1/admin/users/:userId/unblock` | Unblock a user via Better Auth `unbanUser`, write `USER_UNBLOCKED` audit event; idempotent if already active |
| DELETE | `/api/v1/admin/users/:userId` | Permanently delete user + sessions/accounts via Better Auth `removeUser`, verify removal, write `USER_DELETED` audit event |
| POST | `/api/v1/admin/users/:userId/role` | Change role only between `user` and `admin` via Better Auth `setRole`; self change/Super Admin changes rejected; writes `USER_ROLE_CHANGED` audit event with previous/new role |
| GET | `/api/v1/admin/audit-logs` | Return latest 200 safe audit events from MongoDB (`audit_events`) for Super Admin (`audit_logs.read`) with actor/action/target/result/metadata/timestamp; no credentials/tokens/hashes |

Self block/delete is rejected (`400 CANNOT_MODIFY_SELF`); blocking/deleting the last active Super Admin is rejected (`409 LAST_SUPER_ADMIN_PROTECTED`); invalid/missing IDs return `400 INVALID_USER_ID` / `404 USER_NOT_FOUND`; Admin/User/unauthenticated requests return 403/401. User-management data is live MongoDB data (not demo fixtures).

### Implemented SMS Core APIs (Phase 3)
Owner-scoped to the verified authenticated actor (no client owner/user id); mutations require exact trusted frontend `Origin`. Send/history routes require `messages.send` / `messages.read` (Admin and Super Admin allowed; User receives 403). Provider readiness is Super Admin-only (`settings.manage` + `requireSuperAdmin`) and returns only safe configured/not-set booleans and env names — never secret values.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/admin/sms/send` | Send one SMS `{ recipient, senderIdId, text, idempotencyKey? }`; validates E.164 recipient, text 1–1600 chars, approved Sender ID available to actor (own for Admin; any approved for Super Admin), optional idempotency key; calculates GSM-7/UCS-2 encoding+segments; inserts message and calls active provider adapter; returns `201` for new (or `200` for idempotent replay) with persisted lifecycle message; safe errors for validation/provider failures |
| GET | `/api/v1/admin/sms` | List own SMS messages sorted newest-first plus summary counts (`total`, `accepted`, `delivered`, `failed`, `testMessages`) and safe current provider mode (`name`, `mode`, `live`, `simulated`, `configured`) |
| GET | `/api/v1/admin/sms/:messageId` | Return own safe message details/status/provider metadata; invalid/missing/foreign ids return `400 INVALID_MESSAGE_ID` / `404 SMS_MESSAGE_NOT_FOUND` |
| GET | `/api/v1/admin/sms/provider-status` | Super Admin-only safe provider readiness: `provider`, `mode`, `live`, `simulated`, `configured`, `missing` env names, `checks` booleans, `note`, `checkedAt`; no secret values returned |

The frontend recipient input uses a dynamic all-country dial-code selector (247 countries/territories) and emits normalized E.164; the API still independently validates E.164. Twilio safe error mapping translates common trial/recipient/sender/auth codes into actionable safe messages (e.g. 21608 trial unverified recipient requires Twilio Console verification or upgrade) without returning upstream bodies or credentials.

SMS lifecycle statuses: `PENDING_SUBMISSION`, `PROVIDER_ACCEPTED`, `DELIVERED`, `FAILED`, `UNKNOWN`. Default provider is the mock test adapter (`simulated:true`, `providerStatus:"simulated-accepted"`); Twilio is used only when `SMS_PROVIDER=twilio` and required server env vars (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, one of `TWILIO_MESSAGING_SERVICE_SID`/`TWILIO_FROM_NUMBER`, optional `TWILIO_STATUS_CALLBACK_URL`) are present. Audit events `SMS_SUBMIT`/`SMS_SENT`/`SMS_FAILED` contain provider/sender id/status/testMode/failure code only — never message text, recipient, or credentials. Provider runtime failures persist a `FAILED` message and return safe `503 SMS_PROVIDER_FAILED`; unconfigured live provider fails closed `503 SMS_PROVIDER_NOT_CONFIGURED`.

### Implemented Contacts & Contact Groups APIs (Phase 3)
Owner-scoped to the verified authenticated actor (no client user/owner id); state-changing requests require the exact trusted frontend `Origin`. Contacts routes require `contacts.read` / `contacts.manage`; groups routes require `contact_groups.read` / `contact_groups.manage` (Admin and Super Admin allowed; User receives 403).

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/admin/contacts` | List own contacts joined with group name/ids plus summary `{ total, assigned, unassigned }` |
| POST | `/api/v1/admin/contacts` | Create contact `{ name, email, phone, groupId? }`; validates 1–100 name/email/6–15 digit phone; lowercase email + normalized phone unique per owner; optional owner group assignment; writes `CONTACT_CREATED` audit event |
| PATCH | `/api/v1/admin/contacts/:contactId` | Partial update of own contact `{ name?, email?, phone?, groupId? }` (groupId `null` unassigns); uniqueness checks exclude self; writes `CONTACT_UPDATED` audit event |
| DELETE | `/api/v1/admin/contacts/:contactId` | Delete own contact, verify removal, write `CONTACT_DELETED` audit event |
| GET | `/api/v1/admin/contact-groups` | List own groups with member counts plus summary `{ total, membersAssigned }` |
| POST | `/api/v1/admin/contact-groups` | Create group `{ name, description? }`; validates 1–80 name (case-insensitive unique per owner) and ≤300 description; writes `CONTACT_GROUP_CREATED` audit event |
| PATCH | `/api/v1/admin/contact-groups/:groupId` | Partial update of own group `{ name?, description? }`; validates uniqueness; writes `CONTACT_GROUP_UPDATED` audit event |
| DELETE | `/api/v1/admin/contact-groups/:groupId` | Delete own group, unassign all member contacts (`groupId:null`) without deleting them, verify removal, writes `CONTACT_GROUP_DELETED` audit event with `unassignedCount` |

Validation/errors: strict body allowlists reject unknown/owner/role fields (`400 INVALID_REQUEST`); invalid record ids `400 INVALID_CONTACT_ID`/`INVALID_GROUP_ID`; missing/foreign records `404 CONTACT_NOT_FOUND`/`GROUP_NOT_FOUND`; duplicate email/phone/group name `409 DUPLICATE_CONTACT_EMAIL`/`DUPLICATE_CONTACT_PHONE`/`DUPLICATE_GROUP_NAME`; missing fields `400 NO_CONTACT_FIELDS`/`NO_GROUP_FIELDS`; delete/update failures return safe 5xx codes. Contact email/phone values are never included in audit metadata.

### Implemented self-service account settings APIs (Phase 3)
All routes require a verified active session with `dashboard.read` (available to `user`, `admin`, and `super_admin`). Ownership comes only from the server session (`request.authContext.user`), never a client-supplied user id; state-changing requests require the exact configured frontend `Origin`. Responses never include passwords, password hashes, or raw session tokens.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/admin/account` | Return own safe profile (name/email/role/emailVerified/profileNote/timestamps/login metadata/providers), normalized preferences, and active sessions (opaque session id, timestamps, device userAgent, current flag; no token) |
| PATCH | `/api/v1/admin/account/profile` | Update own `{ name, profileNote }` (at least one; name 1–100 chars, note ≤300); name via Better Auth `updateUser`, note on owned user document; writes `ACCOUNT_PROFILE_UPDATED` audit event |
| PATCH | `/api/v1/admin/account/preferences` | Update own notification booleans (`reportNotifications`, `securityReminders`, `productAnnouncements`) and `timezone` (`UTC`, `Asia/Dhaka`, `Europe/London`); writes `ACCOUNT_PREFERENCES_UPDATED` audit event |
| POST | `/api/v1/admin/account/password` | Change own password `{ currentPassword, newPassword }` via Better Auth `changePassword` (current-password check; new 8–128; different from current); writes `ACCOUNT_PASSWORD_CHANGED` audit event without password material |
| POST | `/api/v1/admin/account/avatar` | Upload own profile photo `{ imageDataUrl }` via server-side ImgBB adapter (PNG/JPG/WEBP/GIF ≤2 MB; 4 MB JSON limit only on this route + sender create), store only safe hosted URL in Better Auth `user.image`, verify read-back, write `ACCOUNT_AVATAR_UPDATED` audit event; no key/image bytes/delete URL returned or persisted |
| DELETE | `/api/v1/admin/account/avatar` | Remove own profile photo (Better Auth `updateUser` `image:null`, verified), write `ACCOUNT_AVATAR_REMOVED` audit event; idempotent no-op if none set |
| POST | `/api/v1/admin/account/sessions/revoke-others` | Revoke all other active sessions via Better Auth `revokeOtherSessions`, preserve current session, write `ACCOUNT_SESSIONS_REVOKED` audit event |
| POST | `/api/v1/admin/account/sessions/:sessionId/revoke` | Revoke one other active session owned by the current user via server-side token lookup + Better Auth `revokeSession`; current/foreign/expired sessions rejected; verifies removal; writes `ACCOUNT_SESSION_REVOKED` audit event |

Validation/error behavior: strict body allowlists reject role/privileged/unknown fields (`400 INVALID_REQUEST`); invalid name/note/preferences/password inputs return safe 400 codes; wrong current password returns `400 CURRENT_PASSWORD_INCORRECT` without leaking whether other data exists; password-less account returns `400 PASSWORD_NOT_SUPPORTED`; current session revoke returns `400 CANNOT_REVOKE_CURRENT_SESSION`; invalid/missing/other-user session returns `400 INVALID_SESSION_ID`/`404 SESSION_NOT_FOUND`; unavailable Better Auth methods return safe `503 ACCOUNT_SETTINGS_UNAVAILABLE`; unexpected DB/auth 5xx remain generic errors.

### Implemented Sender ID APIs (Phase 3)
All routes require a verified active session with `sender_ids.manage` (Admin or Super Admin); User receives 403. State-changing requests require the exact configured frontend `Origin`. Admin/Super Admin lists are owner-scoped for non-Super-Admin actors; Super Admin lists all requests and is the only role allowed to approve/reject. Responses return safe request fields and hosted evidence metadata only; image bytes and `IMGBB_API_KEY` are never returned.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/admin/sender-ids` | List Sender ID requests (own requests for Admin; all requests for Super Admin) plus summary counts `total`/`pending`/`approved`/`rejected` |
| POST | `/api/v1/admin/sender-ids` | Create a pending request `{ name, country, imageDataUrl? }`; validates 1–11 letter/number/space name, country text, and duplicate pending/approved requests per owner/name/country; optional base64 image data URL (PNG/JPG/WEBP/GIF ≤2 MB) is uploaded to ImgBB server-side and only safe hosted URLs are stored; writes `SENDER_ID_REQUESTED` audit event. JSON body limit is 4 MB on this route only |
| POST | `/api/v1/admin/sender-ids/:id/review` | Super Admin-only approve/reject `{ decision: "approve"|"reject", reviewNote? }` (note ≤300 chars); only pending requests can be reviewed once; writes `SENDER_ID_APPROVED`/`SENDER_ID_REJECTED` audit event |
| DELETE | `/api/v1/admin/sender-ids/:id` | Delete own request (Admin) unless already approved, or any request (Super Admin); verifies removal and writes `SENDER_ID_DELETED` audit event |

Safety/errors: missing/invalid record id returns `400 INVALID_SENDER_ID`; missing request `404 SENDER_ID_NOT_FOUND`; duplicate `409 SENDER_ID_ALREADY_EXISTS`; already reviewed `409 SENDER_ID_ALREADY_REVIEWED`; requester deleting approved request `409 APPROVED_SENDER_ID_CANNOT_BE_DELETED`; non-owner/non-Super-Admin `403 FORBIDDEN`. Image failures fail closed with safe messages (`400 INVALID_IMAGE`/`INVALID_IMAGE_TYPE`/`IMAGE_TOO_LARGE`, `503 IMAGE_HOSTING_NOT_CONFIGURED` when server `IMGBB_API_KEY` is absent, `503 IMAGE_UPLOAD_FAILED` on upstream failure) without persistence and without exposing credentials.

### Phase 1.5A environment boundary
- No HTTP/API endpoint was added for Super Admin setup or database provisioning. Initial Super Admin setup is a separate offline CLI workflow (`server/scripts/setup-super-admin.js`) with no public route; production is refused by this development workflow.
- Backend startup now requires explicit matching `NODE_ENV` and `DATABASE_ENVIRONMENT` plus valid `MONGODB_URI`/`MONGODB_DB_NAME`; misconfigured or cross-environment targets fail closed at startup without exposing connection strings/secrets. `/api/v1/health` remains liveness only and does not claim MongoDB persistence/readiness.

### Phase 2.5 implementation boundary
- The permission catalogue now defines exactly three active roles (`super_admin`, `admin`, `user`) in `server/auth/role-permissions.js`; role/permission checks are server-side and deny unknown/legacy values. `client/src/lib/permissions.ts` mirrors the three active roles but is not an authorization boundary.
- Better Auth custom Admin ACL roles configure `user` as the default and `super_admin` as the only plugin admin role. `adminUserIds` is omitted; built-in Admin HTTP routes remain blocked.
- Phase 1.2.1 final permission matrix (D-023, with legacy `invitations.manage` removed in Phase 1.3 / D-024): `user` has exactly `dashboard.read` and `reports.read` (no `messages.read`, no SMS/management permissions); `admin` has operational dashboard/reports/messages/contacts/contact-groups/sender-ID permissions but not `users.manage`, `roles.assign`, `settings.manage`, or `audit_logs.read`; `super_admin` has all remaining active permissions (16 total). Public registration always assigns `user`; legacy `operator`/`viewer` accounts fail closed until migrated offline (`server/scripts/migrate-legacy-roles.js`, dry-run default, not executed). Frontend `ROLE_PERMISSIONS` mirrors this matrix for UI visibility only.
- Fresh-session middleware checks session creation time against the configured five-minute threshold. This does not constitute a fresh password challenge, and no privileged role-change API currently uses it.
- Implemented `/api/v1` coverage includes the admin session endpoint, health check, owner-scoped SMS Core routes, owner-scoped Contacts & Contact Groups routes, self-service account settings/avatar routes, Super Admin user-management/role-change/audit-log routes, and Sender ID request/review routes; legacy invitation routes are removed (404). Reporting APIs remain unimplemented.
- **Historical invitation sections below (Phases 2.6–2.7.3) were removed in Phase 1.3 (D-024) and must not be treated as active API behavior.** All `/api/v1/invitations/*` and `/api/v1/admin/invitations*` routes return 404.

## Invitation management API — historical (removed in Phase 1.3; endpoints return 404)
All invitation management routes require a verified Better Auth session, the server-stored `super_admin` role, and `invitations.manage`. Mutating requests also require the exact trusted frontend `Origin` and an `Idempotency-Key`. Invitation responses use `Cache-Control: no-store`; list and validation responses never contain token hashes or raw tokens.

| Method | Endpoint | Purpose | Additional requirements |
|---|---|---|---|
| POST | `/api/v1/admin/invitations` | Create an invitation | JSON `email`, optional `name`, `assignedRole`, `currentPassword`; password re-verification |
| GET | `/api/v1/admin/invitations` | Paginated list with optional `page`, `limit`, `status`, `email`, `createdAfter`, and `createdBefore` filters | No token/hash fields |
| POST | `/api/v1/admin/invitations/:id/resend` | Rotate token and reset expiry | JSON `currentPassword`; password re-verification; compare-and-set state version |
| POST | `/api/v1/admin/invitations/:id/revoke` | Revoke a live pending invitation | Idempotency key; no revival |
| POST | `/api/v1/invitations/validate` | Validate a token without consuming it | JSON `token`; rate-limited; returns `{ valid, status, email, expiresAt }` to the token holder only (Phase 2.7) |
| POST | `/api/v1/invitations/redeem` | Redeem an invitation and create the account | Exact frontend `Origin`; JSON `token`, `name`, `password` only (no email/role fields); `Idempotency-Key` required; dedicated rate limit; see Phase 2.7 below |
| POST | `/api/v1/admin/invitations/:id/recover` | Reconcile a stuck redemption | Super Admin; JSON `currentPassword` with password re-verification; `Idempotency-Key`; see Phase 2.7 below |

Creation returns the invitation record and its `/signup#token=...` URL once to the authenticated Super Admin. Resend returns the newly rotated URL once; replaying the same idempotency key returns a conflict and never replays the URL. The URL uses configured `FRONTEND_ORIGIN`, not the request Host. No email provider is configured; secure manual delivery is temporary. Do not copy URLs into logs, tickets, chat history, or analytics.

Role assignment is immutable after creation and restricted to the four approved scalar role identifiers. Only one active invitation is allowed per normalized email. Resend is accepted only for an unexpired `pending` invitation. Since Phase 2.7, validation returns the invitation status and invited email to the bearer of the token (possession of the 256-bit token is the authorization), while unknown/malformed tokens still return the generic `{ valid: false, status: "invalid", email: null, expiresAt: null }`. Expired pending invitations are transitioned to `expired` and stale `redeeming` invitations (expired lease) to `recovery_required` during validation.

`auth.api.verifyPassword` is used server-side with the incoming Better Auth session headers. The submitted current password is transient, removed from the Express request body before the handler, and never stored, returned, or logged. Better Auth 1.7.31 source exposes this as a server-scoped API endpoint; its installed signature is `{ body: { password }, headers }`. Session-age freshness is not treated as a substitute for this password check.

Audit writes and invitation writes are not transactionally atomic. If creation/resend audit or operation completion fails after persistence, the service attempts to revoke the token before returning a no-store failure; revocation remains applied if its audit write fails. A failed compensation or audit-store outage requires operational reconciliation and is not reported as a successful invitation.

## Phase 2.7 invitation redemption and recovery — historical (removed in Phase 1.3; live database behavior never verified)

### `POST /api/v1/invitations/redeem`
- Request (exact fields only): `{ "token": "...", "name": "...", "password": "..." }` plus an `Idempotency-Key` header. Any `email`, `role`, `emailVerified`, or other field is rejected with 400 before the service runs. The email and role are always read from the reserved invitation record.
- Requires the exact trusted frontend `Origin`, a valid idempotency key (16–128 chars), name of 1–100 trimmed characters, password of 8–128 characters (also enforced by Better Auth), and a configured email-verification provider. When no provider is configured the request fails with 503 `EMAIL_VERIFICATION_NOT_CONFIGURED` before any reservation or account write.
- Flow: non-consuming checks (duplicate account, creator still a verified Super Admin) → atomic `pending → redeeming` reservation with redemption ID, lease expiry, and hashed idempotency key → Better Auth `auth.api.signUpEmail` inside the fail-closed signup gate (`autoSignIn:false`, `requireEmailVerification:true`, so no session and `token:null`) → verify the real user record by ID → dispatch verification via `auth.api.sendVerificationEmail` → `redeeming → consumed` recording the created user ID.
- Success: `201` (or `200` for an idempotent replay with the same key after consumption) with `{ status: "verification_pending", email, emailVerified: false }`, `Cache-Control: no-store`. No session cookie, session token, user ID, role, or verification token is returned. The user must verify the email link and then sign in explicitly (`autoSignInAfterVerification:false`).
- Error codes (all with `Cache-Control: no-store`; messages never echo passwords/tokens): `INVALID_NAME`/`INVALID_PASSWORD`/`INVALID_IDEMPOTENCY_KEY`/`INVALID_REQUEST` (400), `INVITATION_NOT_FOUND` (404), `INVITATION_EXPIRED`/`INVITATION_REVOKED`/`INVITATION_ALREADY_USED`/`INVITATION_IN_PROGRESS`/`EMAIL_ALREADY_REGISTERED`/`RECOVERY_REQUIRED` (409), `INVITATION_NOT_GRANTABLE` (403), `EMAIL_VERIFICATION_NOT_CONFIGURED`/`ACCOUNT_SETUP_UNAVAILABLE`/`RECOVERY_REQUIRED` (503 when recovery marking itself could not be confirmed), `DATABASE_NOT_READY` (503 when required database indexes are not verified present; see Phase 2.7.3 in SYSTEM_ARCHITECTURE.md). Public validate/redeem requests are rate-limited by both client identity (socket address locally; verified Vercel platform headers only when `TRUST_PLATFORM_CLIENT_IP=true`) and invitation-token digest. MongoDB connectivity failures anywhere in the API surface as generic `503 SERVICE_UNAVAILABLE` with `Retry-After: 5` and no driver detail.
- Outcome uncertainty is resolved by reading the user collection, never from the HTTP result alone (Better Auth returns a synthetic user for duplicate emails when verification is required; the service verifies the returned ID exists). Uncertain outcomes become `recovery_required` (409 `RECOVERY_REQUIRED` when marked) and are reconciled only through the recovery endpoint below.

### `POST /api/v1/admin/invitations/:id/recover`
- Super Admin only (`invitations.manage` + Super Admin), exact `Origin`, `Idempotency-Key`, JSON `{ "currentPassword": "..." }` with Better Auth password re-verification, admin-mutation rate limit.
- Reconciles a `redeeming` invitation whose lease expired, or a `recovery_required` invitation: marks stale claims recovery-required, then proves account ownership from live user records. Matching created account → resends verification if still unverified (failure keeps `recovery_required`, 503) → `consumed`/`account_confirmed`. No matching account → `revoked`/`no_account_created`. A recorded account whose email/role mismatches the invitation returns 409 `RECOVERY_ACCOUNT_MISMATCH` for manual investigation. Concurrent duplicate calls: exactly one wins the compare-and-set transition.
- Recovery never deletes accounts and never issues sessions.

### Direct Better Auth sign-up (current behavior after Phase 1.1/1.3)
`POST /api/auth/sign-up/email` (and trailing-slash variant) is the active public registration route, served by Better Auth inside the fail-closed signup gate and the unique `user.email` readiness gate described above. `/api/auth/admin/*` routes remain blocked at the Express boundary with 404. `disableSignUp` stays `true` when the gate hooks are not configured; when configured, documented `hooks.before` + `databaseHooks` reject privileged fields, validate input server-side, force `role:"user"` on this endpoint only, and reject every other account-creation path (Admin `createUser`/internal callers).

## Target API surface — master plan (planned; not yet implemented except auth/session)
Public registration uses Better Auth's documented sign-up endpoint (active; default role `user` assigned server-side; any client-supplied role rejected):
| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | `/api/auth/sign-up/email` | Public registration (name/email/password) | Public; rate-limited; server assigns `user` |
| POST | `/api/auth/sign-in/email` | Login (existing) | Public; rate-limited; deactivated accounts rejected |
| GET | `/api/v1/me` (proposed) | Trusted server-side identity + role for dashboard routing | Authenticated, active |
| GET/PATCH | `/api/v1/me/profile`, password change | Own profile/settings | Authenticated owner |
| GET | `/api/v1/super-admin/users` (+ search/filter) | User management list | Super Admin |
| POST | `/api/v1/super-admin/users/:id/role` | Promote/demote (last-Super-Admin protected, audited, step-up) | Super Admin |
| POST | `/api/v1/super-admin/users/:id/status` | Activate/deactivate (+ session revocation, audited) | Super Admin |
| GET/POST/PATCH/DELETE | `/api/v1/contacts`, `/api/v1/contact-groups` | Owner-scoped contacts/groups CRUD | Authenticated owner (Admin platform views separate) |
| GET/POST | `/api/v1/sender-ids` | Submit/view own Sender IDs + status | Authenticated owner |
| POST | `/api/v1/messages` | Send single SMS via provider adapter | Authenticated owner with approved Sender ID |
| GET | `/api/v1/messages`, `/api/v1/reports/*` | Own history/delivery/usage reports, date filters, export | Authenticated owner |
| GET | `/api/v1/admin/*` | Platform SMS/delivery operations and analytics | Admin + Super Admin per permission |
Invitation management/redemption/recovery endpoints were removed in Phase 1.3 and return 404; do not restore or extend them. All new routes: server-side auth + permission + ownership checks, validated inputs, pagination, consistent envelope, rate limits where needed.

## Other user-management API requirements — routes not implemented
Only an authenticated `super_admin` may change roles, activate/deactivate accounts, or read account-management audit history. Only an existing Super Admin may grant `super_admin`. Sensitive privilege changes require password re-verification. All future state changes must enforce authorization on the backend, protect the last active Super Admin, and write audit events.

Phase 1.1 supersedes the invitation signup UI: `/signup` is now a public registration form (name/email/password/confirm, server-assigned `user` role, no invitation token, no role field); `/login` resolves the role from the server session and routes to `/user`, `/admin`, or `/super-admin` (placeholder guarded pages until dashboards are built). Email verification applies only when a real provider is configured: with no provider, accounts are created unverified and may sign in, and no verification email is claimed; with a provider configured, verification is required and no sign-up session is created. The legacy invitation redemption/recovery endpoints were removed in Phase 1.3; no invitation endpoint remains active.

Historical (Phase 2.7, superseded by D-021): `/signup` was an invitation-redemption page reading a token from the URL fragment and submitting to `/api/v1/invitations/redeem`; direct `POST /api/auth/sign-up/email` was blocked.

### Phase 2.2 route proposal — historical; current URLs superseded

The capabilities and role boundaries are approved; these historical URI/method details were proposals and are not implemented. Phase 2.6 supersedes the proposed invitation management paths with the routes in the preceding table. State-changing routes require server-side permission checks, exact frontend Origin validation, and audit records. User management is never authorized from the client role alone.

| Method | Proposed endpoint | Purpose | Access |
|---|---|---|---|
| GET | `/api/v1/session/capabilities` | Return the authenticated user's safe role and capability identifiers for UI rendering | Authenticated user |
| POST | `/api/v1/auth/invitations/validate` | Validate a token and return only minimal signup-safe state | Unauthenticated; valid token required; rate-limited |
| POST | `/api/v1/auth/invitations/accept` | Set password and create invited account; role/email are derived from invitation | Unauthenticated; valid single-use token required; rate-limited |
| GET | `/api/v1/super-admin/users` | List users with pagination and safe fields | Super Admin |
| GET | `/api/v1/super-admin/invitations` | List pending/recent invitations | Super Admin |
| POST | `/api/v1/super-admin/invitations` | Invite an email to an allowed role; response excludes raw token; fresh authentication when assigning a privileged role | Super Admin |
| POST | `/api/v1/super-admin/invitations/:id/revoke` | Revoke a pending invitation | Super Admin |
| POST | `/api/v1/super-admin/invitations/:id/resend` | Rotate token, invalidate earlier token, and resend | Super Admin |
| PATCH | `/api/v1/super-admin/users/:id/role` | Change another user's role; self-role changes are forbidden; only an existing Super Admin may grant `super_admin`; prevent last-Super-Admin loss | Freshly authenticated Super Admin |
| PATCH | `/api/v1/super-admin/users/:id/status` | Activate/deactivate; deactivation revokes sessions and must preserve the last-Super-Admin invariant | Super Admin |
| GET | `/api/v1/super-admin/audit-events` | Read paginated account-management audit history | Super Admin |

The invitation acceptance endpoints are publicly reachable only to permit invite redemption; they are not open registration or general user-management endpoints. They must reject missing/invalid/expired/revoked/consumed tokens, require email verification, and never accept an invitee-supplied role or email as authoritative. The installed Better Auth version must be proven to support the selected flow without exposing the normal sign-up endpoint or assuming a sign-up hook makes token consumption atomic.

### Phase 2.3 integration findings — source-verified; implementation pending
- The public acceptance request should contain the raw invitation token and password only in a TLS-protected JSON body; the email and assigned role must be read from the invitation record. Avoid token query parameters, access logs, analytics, referrers, and error messages that distinguish account/invitation state.
- The acceptance operation must execute token-hash lookup, `PENDING`/expiry check, one-winner conditional consume, Better Auth user/credential creation, and audit insert within one MongoDB transaction. Verify that the custom invitation model operations and Better Auth server-side create-user operation share the same adapter transaction/session; ordinary native-driver calls outside that session do not join it.
- The Mongo adapter uses transactions by default when configured with the existing `MongoClient`, and retries transient failures. The transaction callback may therefore run more than once. Do not send email or perform other external side effects inside it.
- The transaction helper used internally by Better Auth is exported from `@better-auth/core/context`, but it is not documented as a stable app-level transaction contract and `@better-auth/core` is not currently a direct server dependency. Verify a supported integration or approve a same-version direct dependency before implementing a custom plugin around it.
- Better Auth Admin's server-side `createUser` creates the user and credential account in a transaction, but is not invitation-aware and does not send verification email. Keep built-in Admin HTTP routes blocked; the custom invitation endpoint is the only permitted public account-creation path.
- Sensitive role changes need a backend step-up check. Better Auth 1.7.31 exports `freshSessionMiddleware` from `better-auth/api`; it checks session creation time against `session.freshAge` (default one day), but the Admin `setRole` handler does not use it. Apply a short explicit threshold on custom endpoints; whether this satisfies the approved freshness requirement or requires a password challenge remains unresolved.
- Deactivation should update account state and revoke database sessions in one transaction. Better Auth 1.7.31's Admin `banUser` updates ban fields and deletes sessions in separate operations; do not rely on that endpoint as an atomic account-management API. Continue checking active status in protected Express routes.
- The frontend should keep `/signup` informational until the approved invite flow is implemented. Then it can validate a fragment-delivered token through the API, display the invite-bound email read-only, collect name/password, submit once, and show email-verification instructions. Do not store the raw token in local storage/session storage or send it to analytics.

Do not expose an HTTP Super Admin bootstrap endpoint. Provisioning the first Super Admin is a one-time offline operation. The exact bootstrap command and route contracts remain implementation-design work.

## Response format

Success:

```json
{
  "data": {},
  "meta": {
    "requestId": "uuid"
  }
}
```

Error:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "A safe client-readable explanation",
    "details": [],
    "requestId": "uuid"
  }
}
```

Provider secrets and full upstream responses are never returned unless explicitly safe and necessary.

## Planned platform endpoints — approved role boundaries; routes not implemented

The route list remains a design-level proposal. The final product-owner-confirmed permission matrix is D-023 (Phase 1.2.1): `user` = Dashboard and Reports viewing only; `admin` = Dashboard/Reports plus SMS sending and own Contacts/Contact Groups/Sender IDs management; `super_admin` = all operational permissions plus user viewing, role promote/demote, account activation/deactivation, platform settings, administrative audit logs, and legacy-phase invitation management. No role has a public create-Super-Admin capability. Every future route must enforce server-side permissions and field-level data minimization.

| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| POST | `/api/v1/admin/sms/send` | Submit a single SMS | `super_admin`, `admin` |
| GET | `/api/v1/admin/sms/:id` | Read message status with role-based field filtering | `super_admin`, `admin` |
| GET | `/api/v1/admin/sms` | Paginated message history with role-based field filtering | `super_admin`, `admin` |
| GET | `/api/v1/admin/countries` | List enabled countries | `super_admin`, `admin` |
| GET | `/api/v1/admin/countries/:iso2/sender-ids` | List active approved Sender IDs | `super_admin`, `admin` |
| POST/PATCH/DELETE | `/api/v1/admin/sender-ids` | Manage Sender ID configuration (implemented Sender ID request/review subset is documented above; provider configuration/PATCH remains planned) | `super_admin`, `admin` |
| GET/POST/PATCH/DELETE | `/api/v1/admin/contacts` | List and manage contacts | `super_admin`, `admin` |
| GET/POST/PATCH/DELETE | `/api/v1/admin/contact-groups` | List and manage contact groups | `super_admin`, `admin` |
| GET | `/api/v1/admin/reports` | View permitted reporting data | `super_admin`, `admin`, `user` (permitted reports only) |
| POST | `/api/v1/webhooks/sms/:provider/delivery` | Receive provider delivery receipt | Provider signature |

## Implemented foundation endpoint
- `GET /api/v1/health` is a temporary foundation health check.
- It returns the standard success shape with status and a server-generated request ID; it is not an authentication or SMS endpoint.

## Send request

```json
{
  "idempotencyKey": "optional-client-uuid",
  "countryCode": "880",
  "recipient": "+880...",
  "senderIdId": "Mongo ObjectId string",
  "text": "Message body"
}
```

Validation:
- idempotency key format and length.
- country code and Sender ID eligibility.
- E.164 phone number format.
- message text length and encoding.
- message segment limits according to GSM encoding rules.
- active Sender ID effective dates.
- When using Twilio Messaging Services, the server selects the approved service configuration; the client cannot supply an arbitrary Messaging Service SID or bypass country/Sender ID eligibility.

Send response states:
- `PENDING_SUBMISSION`: provider call has not returned.
- `PROVIDER_ACCEPTED`: provider accepted/queued; not proof of final delivery.
- `DELIVERED`: verified by provider delivery receipt.
- `FAILED`: provider rejected or provider delivery receipt reports failure.
- `UNKNOWN`: state cannot be verified; no stronger claim is made.

## Pagination
- Cursor-based pagination preferred.
- Standard parameters: `limit`, `cursor`, optional `status`, `countryCode`, `createdFrom`, `createdTo`.
- Maximum page size is implementation-defined and bounded.

## Delivery webhook
- Accept only documented provider payload shape and HTTP method.
- Verify signature from provider, use exact raw body, and reject replayed or timestamp-invalid events where supported.
- Return an acknowledgement only after safe validation or an explicitly safe duplicate result.
- Store the normalized event and raw-payload hash.
- Return 2xx for successfully accepted duplicates or replay protection to stop retries.
- Return 5xx for temporary processing failures that permit provider retry.
- Never alter an existing final delivered state to weaker evidence merely because a later event arrives.
- Twilio status callbacks are `POST` requests with `application/x-www-form-urlencoded`; the webhook route must parse and verify this format without discarding parameters before signature validation.
- Twilio callbacks include `MessageSid` and `MessageStatus` (and may include additional evolving parameters). Map the Twilio SID to the internal provider message ID and normalize statuses; persist provider error codes as provider metadata, not internal business logic.
- Twilio does not send a callback for the initial status; record the initial response from the message-create API separately.
- Build the signature-validation URL from the externally visible callback URL and validate `X-Twilio-Signature` with Twilio's official SDK helper. Do not implement the signature algorithm independently.
- Twilio can use a service-level Delivery Status Callback configured on the Messaging Service, or a message-level `StatusCallback`; the message-level URL takes precedence when both are configured. Keep the chosen callback configuration aligned with the webhook route and audit record.

## Error handling
- Centralized Express error middleware.
- Do not expose stack traces or provider credentials.
- Log sanitized errors and assign `requestId`.
- Provider timeout is not automatically a provider rejection.

