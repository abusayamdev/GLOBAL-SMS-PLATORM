# Database Design

Status: Better Auth schema documented; approved role/invitation requirements and Phase 2.3 transaction findings recorded; nothing provisioned
Last updated: 2026-12-19

## Database
- MongoDB Atlas.
- Native MongoDB Node.js driver.
- The database name is supplied through `MONGODB_DB_NAME`. `global_sms_v1` remains a proposed name only; no database connection or provisioning was verified.
- The server uses a single reusable MongoDB client and passes it to Better Auth's adapter for transaction support.

## Better Auth collections
- Better Auth manages the `user`, `session`, `account`, `verification`, and `rateLimit` collections. The Admin plugin adds its authorization fields to the Better Auth user model; there is no separate `admins` collection.
- The MongoDB adapter creates its required indexes asynchronously when the auth instance connects. No migration or schema-generation command is used for this adapter.
- Authentication collection/index creation and the initial administrator have not been verified against a live database. Do not treat the planned schema below as provisioned.

## Collections

### Platform users and roles
Better Auth remains the source of user identity, credentials, sessions, and role fields; no separate `admins` collection is planned. The current implementation is still single-admin (`admin` role plus `ADMIN_EMAIL`) and does not support role-based authorization.

**Approved:** store exactly one role identifier per user in Better Auth's role field: `super_admin`, `admin`, `operator`, or `viewer`. The approved permission matrix is in `BUSINESS_REQUIREMENTS.md`. Permissions are explicit and defined in the application, not stored in a mutable role collection. No credentials, role grants, or app secrets are copied into a separate user-management collection.

### `user_invitations` (approved requirements; schema not provisioned)
Platform-wide invitations are not implemented. This record shape captures approved single-use, email-bound invitation policy while retaining audit history. Generate at least 256 bits of cryptographic randomness and persist only the SHA-256 token digest; any raw token exists only transiently in the invitation-delivery flow and is never persisted or logged. Default expiry is 48 hours and configurable.

```javascript
{
  _id: ObjectId,
  emailNormalized: "invitee@example.com",
  tokenHash: "sha256-digest-of-256-bit-random-token",
  assignedRole: "super_admin|admin|operator|viewer",
  status: "PENDING|ACCEPTED|REVOKED",
  deliveryStatus: "PENDING|SENT|FAILED",
  invitedByUserId: "better-auth-super-admin-id",
  createdAt: ISODate,
  expiresAt: ISODate,
  sentAt: ISODate|null,
  acceptedAt: ISODate|null,
  acceptedByUserId: "better-auth-user-id"|null,
  revokedAt: ISODate|null,
  revokedByUserId: "better-auth-super-admin-id"|null,
  updatedAt: ISODate
}
```

Expired state is derived from `expiresAt`; accepted/revoked records are retained for audit rather than removed by a TTL index. Resending invalidates the previous token. Invitation acceptance must atomically validate and consume the record with account creation while preserving required email verification. The exact delivery status fields and duplicate-pending-invitation policy are implementation details still to be finalized.

#### Required indexes and transaction boundaries — investigation finding
- Create a unique index on `user_invitations.tokenHash`; index normalized email/status/expiry for lookup and management. Do not decide a unique active-invitation-per-email index until the duplicate pending-invitation policy is approved.
- Ensure Better Auth's unique `user.email` index is successfully built before enabling invitation acceptance. The Mongo adapter creates indexes asynchronously, logs index-build errors, and can continue serving requests if uniqueness cannot be created; startup/readiness must not treat a failed unique index as success.
- Use one transaction for conditional invitation consumption, Better Auth user and credential creation, and the corresponding audit event. The operation must recheck token hash, pending state, and `expiresAt > now` inside the transaction. A losing concurrent request must fail without creating an account; duplicate-email/index conflicts must roll back invitation consumption.
- Better Auth 1.7.31's Mongo adapter uses `MongoClient.startSession()` and `withTransaction()` when a client is provided, and may retry transaction callbacks. Do not perform mail delivery or other irreversible side effects in the transaction callback. Transactions require a replica set or sharded cluster; a standalone MongoDB instance cannot satisfy the approved atomicity requirement.
- The custom invitation model/operations must use the same Better Auth transaction adapter/session as account creation. A direct `db.collection(...).updateOne()` call without the transaction's `ClientSession` is outside that transaction, even if it runs inside a Better Auth hook. Verify a custom endpoint/model integration before relying on it.
- If account creation or audit insertion fails, the transaction must roll back the invitation consumption. If email delivery fails after commit, retain no raw token for retry; mark delivery failure safely and require a resend to rotate the token and invalidate the previous one.

#### Required state-changing database operations
1. **Create invitation:** authorize the requesting Super Admin; generate a 32-byte-or-stronger random token; persist only its hash, bound email, role, expiry, creator, and pending status; insert an audit event. Deliver the raw token only after commit.
2. **Resend invitation:** create a new token/hash and atomically revoke the invitation being resent before inserting the replacement; audit the rotation; send only after commit. The previous token must fail validation immediately after commit.
3. **Redeem invitation:** in one transaction, conditionally transition the matching unexpired pending record to accepted, create the Better Auth user and credential using only invite-bound email/role, and insert a redacted audit event. A duplicate-email or audit/account failure must abort and leave the invite usable; a successful commit makes it unusable.
4. **Revoke invitation:** conditionally transition only a pending record to revoked and insert its audit event in the same transaction. Replays/revokes of terminal states must not silently report successful state changes.
5. **Change role/account status:** update the user, required session revocations, shared Super Admin guard/revision, and audit event in one transaction. Reject self-role changes; serialize any operation that could reduce the active Super Admin count.
6. **Bootstrap:** run only offline; serialize on the same guard, require that no active Super Admin already exists, create the first `super_admin`, and write an audit event. Never expose this operation through an HTTP endpoint.
7. **Verify email:** use Better Auth's verification records and token flow, not a second custom email-verification system. Session creation is allowed only after successful verification; the auto-sign-in versus explicit-sign-in behavior remains unresolved.

### `platform_security_state` (proposed concurrency guard; not provisioned)
One candidate is a singleton document in the same MongoDB database to serialize bootstrap and changes that may affect the last active Super Admin. The requirement to protect the last active Super Admin is approved; this specific guard record is not yet selected.

```javascript
{
  _id: "role-governance",
  activeSuperAdminCount: 1,
  revision: 1,
  updatedAt: ISODate
}
```

Update the guard revision and account role/status in one atomic strategy. Every operation that could reduce the active Super Admin count must contend on the same guard record and recheck the count in the transaction; a count-only check is vulnerable to concurrent write skew. Use the same serialized guard for one-time bootstrap. This remains a proposed implementation choice.

### Invitation verification and session lifecycle
The approved email-verification policy means invitation acceptance must not create an authenticated session for an unverified user. Create the Better Auth user/credential with `emailVerified: false`, send verification only after the account/invitation transaction commits, and allow session creation only after Better Auth verifies the email. Auto-sign-in after verification versus a subsequent explicit sign-in is unresolved; verify the selected Better Auth option and cookie behavior before implementation.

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
Approved country/provider Sender ID configuration.

```javascript
{
  _id: ObjectId,
  countryId: ObjectId,
  providerId: "provider-id",
  value: "COMPANY",
  type: "ALPHANUMERIC",
  status: "PENDING_APPROVAL|APPROVED|REJECTED|EXPIRED",
  effectiveFrom: ISODate,
  effectiveTo: ISODate|null,
  evidenceRef: "approved configuration reference",
  lastVerifiedAt: ISODate,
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
  action: "SMS_SUBMIT|SENDER_ID_UPDATE|LOGIN|WEBHOOK_RECEIVED|USER_INVITED|INVITATION_RESENT|INVITATION_ACCEPTED|INVITATION_REVOKED|USER_ROLE_CHANGED|USER_ACTIVATED|USER_DEACTIVATED|SUPER_ADMIN_BOOTSTRAPPED",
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
- `sender_ids`: unique compound `{ providerId, countryId, value, type }`; active lookup `{ status, effectiveFrom, effectiveTo }`.
- `sms_messages`: unique `idempotencyKey`; provider lookup `{ providerId, providerMessageId }`; reporting `{ createdAt, status }`.
- `delivery_receipts`: unique compound `{ providerId, eventKey }`; lookup `{ smsMessageId, receivedAt }`.
- `user_invitations`: unique `{ tokenHash }`; non-unique lookup `{ emailNormalized, status, expiresAt }`. Do not create a TTL index because it would delete invitation history. Whether multiple pending invitations may exist for one email remains to be decided.
- `platform_security_state`: unique singleton `_id`; update conditionally in the same transaction as each Super Admin bootstrap, role, or status change.
- `audit_events`: `{ createdAt }`, `{ actorId, createdAt }`, and `{ targetType, targetId, createdAt }`.
- Last-Super-Admin changes require a shared atomic guard/serialization record modified in the same transaction; a count-then-update check alone is not sufficient under concurrent requests. Exact guard schema remains an implementation decision.

Unique constraints are enforced only after index creation by MongoDB; application-level checks are not substitutes for uniqueness.

## Relationships
- `sender_ids.countryId -> countries._id`
- `sms_messages.senderIdId -> sender_ids._id`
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

