# Database Design

Status: Phase 3 owner-scoped SMS Core (`sms_messages`), Contacts & Contact Groups (`contacts`, `contact_groups`), account settings with ImgBB profile photo (`user.image`), and Sender ID request persistence with live MongoDB verification; Phase 2 live user management and Phase 1.5 authentication persistence verified against owner-approved `GLOBALMessage`; production remains separate/unconfigured and no destructive operations performed
Last updated: 2026-12-20

## Database
- MongoDB Atlas.
- Native MongoDB Node.js driver (no Mongoose/ORM).
- **Owner-approved development database (2026-12-19):** `GLOBALMessage` is designated as the dedicated non-production development database for this project. The historical reason for the name is not recorded in repository code or docs; it is supplied only through local `MONGODB_DB_NAME`. This designation authorizes development use only after explicit environment configuration; it does not authorize dropping collections or modifying existing records.
- **Production separation:** production must use a separate MongoDB database (recommended name `global_sms_production`), independent credentials, `NODE_ENV=production`, `DATABASE_ENVIRONMENT=production`, HTTPS origins, and separately approved production setup procedures. `GLOBALMessage` must never be used as the production database.
- **Explicit environment identity:** `NODE_ENV` and `DATABASE_ENVIRONMENT` must both be exactly `development` or `production` and must match. Unknown/missing/mismatched combinations fail closed. Database-name checks are secondary defense only, not the sole environment identity (development rejects production-looking names; production rejects owner-approved/dev/demo/local/staging/poc/test targets).
- **Validation:** `server/auth/config.js` requires non-empty `MONGODB_URI` and `MONGODB_DB_NAME`, validates the MongoDB protocol/host, and rejects a URI database path that differs from `MONGODB_DB_NAME`. Errors never echo connection strings or credentials. The local `server/.env` now contains `DATABASE_ENVIRONMENT=development` (added as the only env change during the owner-approved live login completion; all secret values remain unprinted/unmodified).
- The server uses a single validated reusable MongoDB client and database object shared by Better Auth's adapter, readiness checks, and session paths; there is no fallback database or silent cross-environment fallback. `server/index.js` closes the HTTP server and MongoClient on SIGINT/SIGTERM when run directly.
- **Live development verification (2026-12-19, owner-approved `GLOBALMessage`):** connected read-only first and then exercised Better Auth through the running Express backend. Verified collections: `user`, `account`, `session`, `verification`, `rateLimit`. Verified indexes: unique `user_email_uidx` (`email`), unique `session_token_uidx` (`token`), `session_userId_idx`, `account_userId_idx`, `verification_identifier_idx`, unique `rateLimit_key_uidx`. Existing database state before writes contained 1 admin user, 1 account, 4 sessions, 0 verification, 1 rateLimit; that existing account was preserved untouched. Three clearly labelled demo accounts now exist in `GLOBALMessage`: `demo.user@example.test` (`user`, created through public `/signup`), `demo.admin@example.test` (`admin` via Better Auth Admin CLI), and `demo.superadmin@example.test` (`super_admin` via Better Auth Admin CLI); each has a Better Auth credential record with a non-plaintext 161-character password hash. Final observed state: 4 users (1 user, 2 admin including the pre-existing admin, 1 super_admin), 4 accounts, 4 baseline sessions (all demo sessions 0), 0 verification, 3 rateLimit. Registration session creation/invalidation, real login redirects, and DB session deletion on logout were observed; no collections were dropped, no migrations run, no existing roles modified, and no production database was touched. `global_sms_v1` remains a proposed/historical name only.

## Dynamic user-management persistence (Phase 2 foundation)
- User list uses existing Better Auth `user`, `session`, and `account` collections. No separate user collection is introduced.
- Best-effort login metadata fields on `user` documents: `lastLoginAt` (Date) and `loginCount` (number), updated via the Better Auth `databaseHooks.session.create.after` hook on successful session creation. Existing accounts without these fields still render using active-session timestamps.
- Blocking uses Better Auth's ban fields (`banned`, `banReason`, `banExpires`) and deletes the user's `session` documents; unblocking clears ban fields; deletion removes the user, `account` documents, and `session` documents through Better Auth's removeUser flow and is read-back verified.
- Sensitive user-management actions insert best-effort audit documents into `audit_events` (`USER_BLOCKED`, `USER_UNBLOCKED`, `USER_DELETED`, `USER_ROLE_CHANGED` with previousRole/newRole) with actor/target IDs, emails/roles, reason metadata, result, requestId, and createdAt; no passwords, hashes, session tokens, or connection strings. The Audit Logs UI is now wired to `GET /api/v1/admin/audit-logs` and displays real `audit_events` records (latest 200). Role changes update Better Auth's user role and are audited.
- Self-modification and last-active-Super-Admin block/delete are refused. Existing user-management list reads do not expose password/hash/account identifier/session token fields.

## Sender ID request persistence (Phase 3)
- `sender_ids` documents now persist owner-scoped Admin/Super Admin Sender ID requests and Super Admin review decisions through `server/sender-ids/service.js`; this is the active implemented shape. Provider/country routing configuration fields from the earlier plan are future work and are not assumed by current code.
- Stored fields: `ownerUserId`, `ownerName`, `ownerEmail`, `name` (uppercase 1–11 letters/numbers/spaces), `country`, `status: "pending"|"approved"|"rejected"`, `evidenceImage` (null or safe ImgBB metadata `{url, displayUrl, thumbUrl, hostedBy:"imgbb", uploadedAt}`), `reviewNote`, `reviewedBy`, `reviewedByEmail`, `reviewedAt`, `createdAt`, `updatedAt`.
- The service creates `{ownerUserId:1, createdAt:-1}` (`sender_ids_owner_created_idx`) and `{status:1, createdAt:-1}` (`sender_ids_status_created_idx`) indexes. Duplicate pending/approved requests for the same owner/name/country are checked at application level and rejected with 409; review uses a compare-and-set on `status:"pending"` so a request can be reviewed only once.
- Evidence image bytes and the ImgBB API key are never stored in MongoDB. The server-side ImgBB adapter uploads the image using environment-only `IMGBB_API_KEY`, verifies returned HTTPS ImgBB URLs, and only those safe URLs are stored. If the key is absent, upload fails closed and no Sender ID document is created; requests without an image still work.
- `audit_events` records `SENDER_ID_REQUESTED`, `SENDER_ID_APPROVED`, `SENDER_ID_REJECTED`, and `SENDER_ID_DELETED` with actor/target IDs, safe metadata (name, country, status transition, reviewNote, hasEvidenceImage/evidenceHostedBy), result, requestId and createdAt; image bytes, API keys, passwords, hashes, and session tokens are never recorded.

## Self-service account settings persistence (Phase 3)
- Uses existing Better Auth `user`, `session`, and `account` collections; no new collection or schema migration is introduced.
- Profile note is stored as `user.profileNote` (string, max 300 chars) and preferences as `user.preferences` (`{ reportNotifications: boolean, securityReminders: boolean, productAnnouncements: boolean, timezone: "UTC"|"Asia/Dhaka"|"Europe/London" }`); missing/malformed values normalize to safe defaults. `user.updatedAt` refreshes on profile/preferences writes. Name updates use Better Auth `updateUser`; email/role are not editable through these endpoints.
- Active sessions are read from `session` with owner filter (`userId` matches the authenticated ObjectId/string) and `expiresAt > now`, projection/selection omitting tokens; the API exposes only session id/timestamps/device/cap. Current-session matching uses the server session id/token internally. Password changes use Better Auth `changePassword` against the credential `account` document; individual revocation uses server-side token lookup + Better Auth `revokeSession`; revoke-others uses Better Auth `revokeOtherSessions` and verifies no other active sessions remain.
- Account actions write best-effort `audit_events` (`ACCOUNT_PROFILE_UPDATED`, `ACCOUNT_PREFERENCES_UPDATED`, `ACCOUNT_PASSWORD_CHANGED`, `ACCOUNT_SESSION_REVOKED`, `ACCOUNT_SESSIONS_REVOKED`) with actor/target id/email/role, requestId, result, and safe metadata (changed fields/sessionId/revokedCount); passwords, hashes, tokens, and credentials are never stored or returned.

## SMS Core persistence (Phase 3)
- New collection `sms_messages` stores one owner-scoped record per submission; provider credentials are never stored in MongoDB (env/super-admin readiness only). Fields: `{ _id, ownerUserId, idempotencyKey, senderIdId, senderName, senderCountry, recipientE164, text, encoding, segmentCount, status, provider, simulated, providerMessageId, providerStatus, providerReasonCode, failureCode, providerAcceptedAt, deliveredAt, createdAt, updatedAt }`.
- Indexes (created lazily by the service): `{ownerUserId:1, createdAt:-1}` (`sms_messages_owner_created_idx`), unique partial `{ownerUserId:1, idempotencyKey:1}` where `idempotencyKey` is a string (`sms_messages_owner_idempotency_uidx`), unique partial `{provider:1, providerMessageId:1}` where `providerMessageId` is a string (`sms_messages_provider_message_uidx`).
- Status lifecycle: `PENDING_SUBMISSION` at insert → `PROVIDER_ACCEPTED` (mock default with `simulated:true`, `providerStatus:"simulated-accepted"`, or Twilio accepted/queued) / `DELIVERED` / `FAILED` / `UNKNOWN`. Idempotent replay with same owner+key returns the existing record without another provider call; duplicate-key races return existing or rethrow. Provider failure marks the inserted record `FAILED` with safe `failureCode` and never stores upstream secret/error detail.
- Audit events: `SMS_SUBMIT`, `SMS_SENT`, `SMS_FAILED` with actor/target id, provider, senderIdId, status/providerMessageId, testMode flag, failureCode/result/requestId/createdAt. Message text and recipient plaintext are stored only in `sms_messages` for the owner and are never written to audit events. Mock/test records are clearly marked `simulated:true` and never claim real carrier delivery.

## Contacts & Contact Groups persistence (Phase 3)
- New collections `contacts` and `contact_groups` are owner-scoped by `ownerUserId` (Better Auth user id string); every query/mutation filters by the authenticated actor. Deleting a group unassigns its contacts (`groupId:null`) rather than deleting contacts.
- `contacts`: `{ _id, ownerUserId, name, email (lowercase), phone, phoneNormalized (digits), groupId: ObjectId|null, createdAt, updatedAt }`. Indexes (created lazily by the service): `{ownerUserId:1, createdAt:-1}` (`contacts_owner_created_idx`), unique `{ownerUserId:1, email:1}` (`contacts_owner_email_uidx`), unique `{ownerUserId:1, phoneNormalized:1}` (`contacts_owner_phone_uidx`), `{ownerUserId:1, groupId:1}` (`contacts_owner_group_idx`). Contact names 1–100, valid email ≤254, phone format 6–15 digits; group assignment must reference an owned group.
- `contact_groups`: `{ _id, ownerUserId, name, nameKey (lowercase), description, createdAt, updatedAt }`. Indexes: `{ownerUserId:1, createdAt:-1}` (`contact_groups_owner_created_idx`), unique `{ownerUserId:1, nameKey:1}` (`contact_groups_owner_name_uidx`). Names 1–80 (case-insensitive unique per owner), description ≤300.
- Audit events: `CONTACT_CREATED`, `CONTACT_UPDATED`, `CONTACT_DELETED`, `CONTACT_GROUP_CREATED`, `CONTACT_GROUP_UPDATED`, `CONTACT_GROUP_DELETED` with actor/target ids, names/changed fields/group ids/unassignedCount/requestId/result; contact email/phone values are never included. Duplicate MongoDB unique-key races map to safe 409 errors.
- Profile avatar: Better Auth `user.image` stores only the validated HTTPS ImgBB hosted URL (uploaded server-side from a ≤2 MB PNG/JPG/WEBP/GIF image data URL; bytes/API key/delete URL never stored). `ACCOUNT_AVATAR_UPDATED`/`ACCOUNT_AVATAR_REMOVED` audit events store safe provider/hasImage metadata.

## Database-first development rules (Phase 1.5A)
- Every persistent application feature must persist data in the actual development MongoDB database through the Express API; frontend code must never connect to MongoDB directly.
- No production feature may depend on hardcoded/mock data. Temporary UI previews and fixtures must be clearly labelled as preview/sample data and are not persistence claims.
- Validate request data on the backend and enforce authorization on the server from the verified session/role; never rely on frontend visibility or client-supplied roles.
- Use appropriate MongoDB indexes/constraints for new collections and support transactional/atomic behavior where required; never drop collections or rebuild indexes destructively without explicit approval.
- Handle database failures safely (generic errors without driver detail/secrets) and never claim persistence until verified against the real approved development database.
- Preserve MongoDB Native Driver and Better Auth; do not introduce Mongoose, Redis, JWT, or unnecessary infrastructure.
- Development and production use independent configuration/credentials and must never silently fall back to each other.

## Better Auth collections
- Better Auth manages the `user`, `session`, `account`, `verification`, and `rateLimit` collections. The Admin plugin adds its authorization fields to the Better Auth user model; there is no separate `admins` collection.
- The MongoDB adapter creates its required indexes asynchronously when the auth instance connects. No migration or schema-generation command is used for this adapter.
- Authentication collection/index creation and the initial administrator have not been verified against a live database. Do not treat the planned schema below as provisioned.

## Collections

### Platform users and roles
Better Auth remains the source of user identity, credentials, sessions, and role fields; no separate `admins` collection is planned. As of Phase 1.2 the active application roles are exactly `super_admin`, `admin`, and `user`; the Admin plugin default role and public registration default are `user`. The former `ADMIN_EMAIL` authorization restriction was removed (admin authorization is role-based). Legacy `operator`/`viewer` values must be migrated to `user` offline before authorization accepts them (fail closed until then).

#### Legacy role migration strategy (`server/scripts/migrate-legacy-roles.js`; not executed)
- Mapping: `operator → user`, `viewer → user`, `user → user`, `admin → admin`, `super_admin → super_admin`. Only the `role` field is changed; `_id`, email, name, timestamps, credentials/sessions are untouched. No accounts are deleted or recreated.
- Behavior: dry-run by default with per-role counts and planned changes; `--apply` requires `ROLE_MIGRATION_CONFIRMATION=I_CONFIRM_ROLE_MIGRATION`; dedicated `ROLE_MIGRATION_MONGODB_URI`, `ROLE_MIGRATION_DB_NAME` (non-production development/dev/staging/poc/test name pattern), `ROLE_MIGRATION_ALLOWED_HOST` (exact host), and `ROLE_MIGRATION_EXPECTED_REPLICA_SET` (must report writable primary and wire version ≥ 7); refuses when `NODE_ENV=production`; refuses to modify when unknown or missing role values exist; conditional `updateOne({_id, role})` per affected user; idempotent (second run reports 0 changes); errors print safe messages only. It has been verified only with fake MongoDB fixtures — no live database connection or migration was performed.
- Backup/rollback: before applying, export affected users (`_id`, `email`, `role`) or run `mongodump` for the database; rollback restores each migrated account's original `operator`/`viewer` role from that export (migration itself is one-way and idempotent).

**Approved:** store exactly one role identifier per user in Better Auth's role field: `super_admin`, `admin`, `operator`, or `viewer`. The approved permission matrix is in `BUSINESS_REQUIREMENTS.md`. Permissions are explicit and defined in the application, not stored in a mutable role collection. No credentials, role grants, or app secrets are copied into a separate user-management collection.

**Implementation status:** Role validation and permission definitions are in application code. Existing database records were not inspected or migrated as part of Phase 2.5; no role was assigned, and no schema/index change or live Better Auth database behavior is claimed. Missing, unknown, and multiple-role values fail closed in the current authorization middleware.

### `user_invitations` (legacy — application read/write removed in Phase 1.3; collection not provisioned or modified)
**Phase 1.3 note:** The legacy invitation repository/service/routes and all invitation indexes setup were removed from the application in Phase 1.3 (D-024). `user_invitations`, `invitation_operations`, and `invitation_rate_limits` are no longer read or written by this codebase; existing records (if any) are untouched and must not be dropped or migrated without separate explicit approval. The schema/index/version details below are retained as historical design records only and are no longer active application behavior. Public registration uses Better Auth's `user` collection with server-forced `role:"user"`; the readiness check now inspects only the unique `user.email` index.

```javascript
{
  _id: ObjectId,
  emailNormalized: "invitee@example.com",
  name: "Invitee Name", // optional
  tokenHash: "sha256-hex-digest",
  assignedRole: "super_admin|admin|operator|viewer",
  status: "pending|redeeming|consumed|revoked|expired|recovery_required",
  stateVersion: 0,
  createdBy: "better-auth-super-admin-id",
  createdAt: ISODate,
  updatedAt: ISODate,
  expiresAt: ISODate,
  lastResentAt: ISODate|null,
  redeemingAt: ISODate|null,
  redemptionId: "opaque-attempt-id"|null,
  redemptionLeaseExpiresAt: ISODate|null,
  redemptionIdempotencyKeyHash: "sha256-hex-digest"|null,
  redemptionRequestId: "server-generated-request-id"|null,
  createdUserId: "better-auth-user-id"|null,
  consumedUserId: "better-auth-user-id"|null,
  consumedAt: ISODate|null,
  revokedAt: ISODate|null,
  revokedBy: "better-auth-super-admin-id"|null,
  recoveryReason: "account_creation_uncertain|account_creation_failed|verification_delivery_failed|audit_write_failed|process_restart|one_time_delivery_failed"|null,
  recoveredAt: ISODate|null,
  recoveredBy: "better-auth-super-admin-id"|null,
  recoveryResolution: "account_confirmed|no_account_created"|null,
  requestId: "server-generated-request-id"
}
```

Invitation records are retained; they have no TTL deletion index. Listing derives `expired` for stale pending records, and service operations persist the `pending → expired` transition with an audit event. The assigned role is immutable. A single active invitation per normalized email is enforced, and resend atomically swaps the one token hash on the pending record. Raw tokens are returned only in the create/resend response URL fragment and are not persisted.

#### Indexes and compare-and-set state updates
- Unique `{ tokenHash: 1 }` prevents digest duplication.
- Unique partial `{ emailNormalized: 1 }` for `status in ["pending", "redeeming", "recovery_required"]` prevents concurrent active invitations for one normalized email. MongoDB 7.0 documents `$in` support in `partialFilterExpression`; any pre-existing duplicate active records make index initialization fail closed.
- `{ emailNormalized: 1, createdAt: -1 }` supports listing/search; `{ status: 1, expiresAt: 1, updatedAt: 1 }` supports status/expiry operations; `{ status: 1, redeemingAt: 1, stateVersion: 1 }` supports redemption recovery.
- Unique partial `{ redemptionId: 1 }` where `redemptionId` is a string prevents redemption-ID reuse across documents and supports the signup-gate reservation lookup.
- `{ status: 1, redemptionLeaseExpiresAt: 1 }` supports stale-lease reconciliation scans.
- MongoDB's built-in `_id` index supports invitation ID lookup.
- State changes use conditional `findOneAndUpdate` filters on `_id`, current status, `stateVersion`, and expiry/redemption attempt where relevant, returning the exact post-update document snapshot. Resend replaces the hash and increments the version in one atomic document update; concurrent requests using the same version have one winner.
- No transaction is assumed. The invitation mutation, audit insert, and idempotency-operation update are separate writes. The service compensates unexposed create/resend links by attempting to revoke the invitation if later audit/operation persistence fails. A revoke remains revoked if its audit write fails. Recovery from a failed audit or process crash may require operational reconciliation.
- `invitation_operations` stores a hash-derived operation ID, actor/action, request ID, and `started|completed|failed` status. Raw idempotency keys and passwords are not stored. Create/resend/revoke require `Idempotency-Key`; replay never returns a prior one-time URL.
- `invitation_rate_limits` stores hashed identities and fixed-window counters with a TTL index. Raw IP addresses and tokens are not stored in rate-limit records.
- `audit_events` receives invitation action records with deterministic event IDs and allowlisted metadata; token values/hashes and passwords are prohibited.

#### Implemented state transitions
- `pending → expired|revoked|redeeming`
- `redeeming → consumed|recovery_required`
- `recovery_required → consumed|revoked` only through a controlled recovery helper with an explicit resolution.
- `consumed`, `revoked`, and `expired` are terminal. No resend or transition revives them.
- Public validation (Phase 2.7) returns `{ valid, status, email, expiresAt }` to the token holder; it never consumes a pending invitation. It persists `pending → expired` for due invitations and `redeeming → recovery_required` for expired leases.
- Redemption (Phase 2.7) claims `pending → redeeming` with a redemption ID, lease expiry (default 10 minutes, `INVITATION_REDEMPTION_LEASE_MINUTES`), request ID, and hashed idempotency key in one conditional update. After Better Auth creates the account, the service conditionally records `createdUserId` on the still-`redeeming` document, dispatches email verification, then transitions `redeeming → consumed`. Any uncertain outcome transitions to `recovery_required` with the created user ID recorded when known. Writes are separate documents/collections and are **not** transactionally atomic; the state machine plus recovery reconciliation provides the safety property. A crash leaves the invitation unavailable until lease expiry/recovery.
- Idempotent retry: a consumed invitation whose stored idempotency-key hash matches returns the verification-pending result without creating another account; the same token with a different key is rejected as already used.

#### Future account-creation transaction boundary — still unverified
- Ensure Better Auth's unique `user.email` index is successfully built before enabling invitation acceptance. The Mongo adapter creates indexes asynchronously, logs index-build errors, and can continue serving requests if uniqueness cannot be created; startup/readiness must not treat a failed unique index as success.
- Future account creation, invitation consumption, and account-creation audit consistency still need a separately approved and proven strategy. Do not claim those writes are atomic based on the current management repository.
- Better Auth 1.7.31's Mongo adapter uses `MongoClient.startSession()` and `withTransaction()` when a client is provided, and may retry transaction callbacks. Do not perform mail delivery or other irreversible side effects in the transaction callback. Transactions require a replica set or sharded cluster; a standalone MongoDB instance cannot satisfy the approved atomicity requirement.
- The custom invitation model/operations must use the same Better Auth transaction adapter/session as account creation. A direct `db.collection(...).updateOne()` call without the transaction's `ClientSession` is outside that transaction, even if it runs inside a Better Auth hook. Verify a custom endpoint/model integration before relying on it.
- Phase 2.7 deliberately does **not** use the undocumented `@better-auth/core/context` transaction helpers or a cross-collection transaction. It uses the documented server sign-up API behind the fail-closed gate plus the Option A state machine and Super Admin reconciliation (D-019). Cross-collection atomicity of user + invitation + audit remains unproven and is not claimed; live replica-set execution of the guarded harness is still pending.

#### Other approved state-changing database operations
1. **Change role/account status:** update the user, required session revocations, shared Super Admin guard/revision, and audit event using a separately approved safe atomic strategy. Reject self-role changes; serialize any operation that could reduce the active Super Admin count.
2. **Bootstrap:** run only offline; require the explicit target/replica-set safeguards, create the first `super_admin`, and write an audit event. Never expose this operation through an HTTP endpoint.
3. **Verify email:** use Better Auth's verification records and token flow, not a second custom email-verification system. Session creation is allowed only after successful verification; the auto-sign-in versus explicit-sign-in behavior remains unresolved.

### Initial Super Admin setup workflow (Phase 1.5A, prepared only — not executed)
- **Legacy script:** `server/scripts/bootstrap-super-admin.js` remains a legacy promotion workflow for an existing verified/active legacy `admin` account; it does not create an account or password hash. It is dry-run by default, requires separate dedicated target variables/host/replica set, and refuses production-like environments. It was not run and created no records.
- **New initial setup CLI:** `server/scripts/setup-super-admin.js` is the prepared development-only initial Super Admin workflow. It uses Better Auth 1.7.31's documented Admin server API (`auth.api.createUser`) with `@better-auth/mongo-adapter` on a single validated database, so password hashing and `user`/`account` record creation stay Better Auth-compatible. It accepts only `--dry-run` (default) or `--apply`; uses dedicated `SUPER_ADMIN_SETUP_*` variables with no fallback to `MONGODB_URI`/`MONGODB_DB_NAME`; requires `NODE_ENV=development`, `SUPER_ADMIN_SETUP_ENVIRONMENT=development`, exact allowed host, matching URI database path, expected writable replica set/wire version ≥7, and either the owner-approved `GLOBALMessage` or a `global_sms_development`/`global_sms_dev*` database name.
- `--apply` requires `SUPER_ADMIN_SETUP_CONFIRMATION=I_CONFIRM_DEVELOPMENT_SUPER_ADMIN_SETUP` and `SUPER_ADMIN_SETUP_PASSWORD` (8–128 chars; env-only, never logged/returned). Existing same-email `super_admin` is an idempotent no-op; any existing account with another role is refused (no overwrite/modify); account creation is verified by reading back the persisted `super_admin` record. Production is refused with a message requiring a separately approved production procedure.
- **No account was created in Phase 1.5A** and the CLI was not run against MongoDB; only fake-client and Better Auth in-memory adapter unit tests were run. Successful setup does not create a separate `platform_security_state` or audit document.

### `platform_security_state` (legacy bootstrap script target; not provisioned)
The legacy offline bootstrap script uses a singleton `_id: "role-governance"` document in the same MongoDB database and updates it in the bootstrap transaction. This is currently implemented only as part of legacy bootstrap preparation. It is not yet a shared guard for online role/status changes, no document was created, and no concurrent database invariant is verified.

```javascript
{
  _id: "role-governance",
  activeSuperAdminCount: 1,
  revision: 1,
  updatedAt: ISODate
}
```

For future role/status operations, update the guard revision and account role/status in one atomic strategy. Every operation that could reduce the active Super Admin count must contend on the same guard record and recheck the count in the transaction; a count-only check is vulnerable to concurrent write skew. The bootstrap script follows the singleton-write pattern for one-time bootstrap, but a production shared guard protocol remains to be implemented and integration-tested.

### Invitation verification and session lifecycle
The approved email-verification policy means invitation acceptance must not create an authenticated session for an unverified user. Implemented in Phase 2.7: Better Auth creates the user/credential with `emailVerified: false` (`autoSignIn:false`); verification is dispatched through `auth.api.sendVerificationEmail` after the account record is verified and before consumption; `autoSignInAfterVerification:false` requires an explicit sign-in after verification. A database session hook also rejects session creation for unverified or banned users. Verification records/tokens remain Better Auth-managed; this project stores no verification tokens. The mock email adapter used in tests keeps sends in memory only and is never reachable in production. Live email delivery is blocked until a provider is configured (see SECURITY_POLICY.md).

#### Master-plan data model (2026-12-19; supersedes single-admin assumptions below)
- New domains are **owner-scoped**: `contacts`, `contact_groups` (+ membership), `sender_ids`, `sms_messages`, and usage/report source records each carry `ownerUserId` (Better Auth user `_id` as string) and every query/mutation filters by the authenticated owner (Admin/Super Admin platform views are separate explicit queries). Indexes: `{ownerUserId:1, createdAt:-1}`, `{ownerUserId:1, email/phone:1}` unique where applicable (contacts per owner), `{ownerUserId:1, status:1, createdAt:-1}` (messages), provider message ID unique per provider.
- Users gain/keep activation enforcement: role is exactly one of `user|admin|super_admin` after migration (`operator`/`viewer` remapped); deactivation sets banned/status and deletes that user's sessions in the same operation (atomic where the driver/replica set supports it; otherwise session deletion is verified before responding success).
- `user_invitations`, `invitation_operations`, and redemption fields are **legacy archived data** after Phase 1.3: the application code that wrote/read them was removed; collections are not dropped or migrated in that phase. Any future cleanup/archiving is a separately approved operation; no new invitation writes occur.
- `sms_messages` (below) gains `ownerUserId`, `senderIdId`, `contactId?`, `provider`, `providerMessageId`, normalized `toE164`, `segments`, `status` lifecycle, `providerAcceptedAt`, `deliveredAt`, `failureCode`, `createdAt/updatedAt`; `delivery_receipts` keyed by provider message ID with idempotent monotonic status application. `usage_records` (per-message provider cost/segment snapshot) supports future credits/billing without an MVP wallet.
- Pagination is cursor- or offset-based with `{ownerUserId, createdAt}` compound indexes on every list endpoint; timestamps are server-generated; secrets/provider keys live in environment variables only, never in documents.

### `countries`
Country configuration.

```javascript
{
  _id: ObjectId,
  iso2: "BD",
  callingCode: "880",
  senderIdSupport: true,
  active: true,
  providers: ["providerId"],
  lastVerifiedAt: ISODate,
  createdAt: ISODate,
  updatedAt: ISODate
}
```

### `sender_ids`
Owner-scoped Sender ID requests (implemented Phase 3 shape; provider/country routing fields remain future work).

```javascript
{
  _id: ObjectId,
  ownerUserId: "better-auth-user-id",
  ownerName: "Admin name",
  ownerEmail: "admin@example.test",
  name: "GLOBALSMS",
  country: "Bangladesh",
  status: "pending|approved|rejected",
  evidenceImage: {
    url: "https://i.ibb.co/...",
    displayUrl: "https://ibb.co/...",
    thumbUrl: "https://i.ibb.co/...",
    hostedBy: "imgbb",
    uploadedAt: ISODate
  } | null,
  reviewNote: "string"|null,
  reviewedBy: "better-auth-user-id"|null,
  reviewedByEmail: "super@example.test"|null,
  reviewedAt: ISODate|null,
  createdAt: ISODate,
  updatedAt: ISODate
}
```

### `sms_messages`
One internal record per user submission attempt.

```javascript
{
  _id: ObjectId,
  idempotencyKey: "client-or-server-key",
  adminId: "better-auth-user-id",
  countryId: ObjectId,
  senderIdId: ObjectId,
  providerId: "provider-id",
  recipientE164: "+880...",
  recipientHash: "deterministic-hash",
  textHash: "hash",
  segmentCount: 1,
  status: "PENDING_SUBMISSION|PROVIDER_ACCEPTED|DELIVERED|FAILED|UNKNOWN",
  providerMessageId: "provider-id"|null,
  providerStatus: "raw normalized provider status"|null,
  providerReasonCode: "provider-code"|null,
  providerAcceptedAt: ISODate|null,
  deliveredAt: ISODate|null,
  providerSubmittedAt: ISODate|null,
  createdAt: ISODate,
  updatedAt: ISODate
}
```

Recipient plaintext is limited to provider submission and operational retrieval; recipient hash supports safe deduplication searches. Message text should not be placed in provider-independent audit metadata.

### `delivery_receipts`
Provider webhook events before normalization.

```javascript
{
  _id: ObjectId,
  smsMessageId: ObjectId|null,
  providerId: "provider-id",
  providerMessageId: "provider-id"|null,
  eventKey: "provider-deduplication-key",
  rawPayloadHash: "sha256",
  normalizedStatus: "DELIVERED|FAILED|UNKNOWN",
  reasonCode: "provider-code"|null,
  receivedAt: ISODate,
  processedAt: ISODate,
  processingResult: "APPLIED|IGNORED_DUPLICATE|UNMATCHED"
}
```

### `audit_events`
Security and operational evidence.

```javascript
{
  _id: ObjectId,
  actorId: "better-auth-user-id"|null,
  action: "SMS_SUBMIT|SENDER_ID_REQUESTED|SENDER_ID_APPROVED|SENDER_ID_REJECTED|SENDER_ID_DELETED|SENDER_ID_UPDATE|LOGIN|WEBHOOK_RECEIVED|USER_INVITED|INVITATION_RESENT|INVITATION_ACCEPTED|INVITATION_REVOKED|USER_BLOCKED|USER_UNBLOCKED|USER_DELETED|USER_ROLE_CHANGED|USER_ACTIVATED|USER_DEACTIVATED|SUPER_ADMIN_BOOTSTRAPPED",
  targetType: "sms_message|sender_id|country|user|invitation",
  targetId: "string",
  result: "SUCCESS|FAILURE",
  metadata: {
    previousRole: "role"|null,
    newRole: "role"|null,
    invitationId: "string"|null,
    previousStatus: "status"|null,
    newStatus: "status"|null,
    requestId: "uuid"
  },
  ipHash: "optional hash",
  createdAt: ISODate
}
```

## Indexes and constraints
- Better Auth creates unique/indexed authentication fields through its MongoDB adapter. The application does not create an `admins` collection.
- `countries`: unique `iso2`.
- `sender_ids` (implemented Phase 3): `{ ownerUserId: 1, createdAt: -1 }` (`sender_ids_owner_created_idx`) and `{ status: 1, createdAt: -1 }` (`sender_ids_status_created_idx`). Earlier planned unique `{ providerId, countryId, value, type }`/effective-date indexes apply only if/when provider routing configuration is added.
- `sms_messages`: unique `idempotencyKey`; provider lookup `{ providerId, providerMessageId }`; reporting `{ createdAt, status }`.
- `delivery_receipts`: unique compound `{ providerId, eventKey }`; lookup `{ smsMessageId, receivedAt }`.
- `user_invitations` (historical; app index initialization removed in Phase 1.3): unique `{ tokenHash }`; non-unique lookup `{ emailNormalized, status, expiresAt }`. Existing indexes/data, if present in a database, are left untouched. Active application indexes now cover Better Auth `user` (unique `user.email` verified by readiness) plus future operational collections.
- `platform_security_state`: unique singleton `_id`; update conditionally in the same transaction as each Super Admin bootstrap, role, or status change.
- `audit_events`: `{ createdAt }`, `{ actorId, createdAt }`, and `{ targetType, targetId, createdAt }`.
- Last-Super-Admin changes require a shared atomic guard/serialization record modified in the same transaction; a count-then-update check alone is not sufficient under concurrent requests. Exact guard schema remains an implementation decision.

Unique constraints are enforced only after index creation by MongoDB; application-level checks are not substitutes for uniqueness.

## Relationships
- `sender_ids.ownerUserId` references the Better Auth user id (string); planned `sender_ids.countryId -> countries._id` applies only when provider routing configuration is implemented.
- `sms_messages.senderIdId -> sender_ids._id` (planned until SMS core is implemented)
- `sms_messages.countryId -> countries._id`
- `delivery_receipts.smsMessageId -> sms_messages._id`

## Retention and security
- Audit-event retention has an approved initial target of one year and must remain configurable; legal/regulatory requirements may require a different period. Do not hard-code irreversible deletion before legal-hold and retention-change behavior are designed. Other data-retention periods remain subject to approval.
- Provider credentials, webhook signing keys, and API secrets are never stored in MongoDB; they are deployment environment secrets. Database records may store provider identifiers, capability evidence references, approval state, and non-secret operational metadata only.
- Database network access is restricted to Vercel/API execution and approved administrators.
- Encryption at rest and TLS are configured by MongoDB Atlas.
- Application credentials use least-privilege Atlas roles.
- Audit events and delivery payload hashes are retained without unnecessary secrets.
- Backups and restore testing follow MongoDB Atlas deployment policy.

