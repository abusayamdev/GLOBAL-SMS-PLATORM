# Database Design

Status: Planning — awaiting approval  
Last updated: 2026-12-19

## Database
- MongoDB Atlas.
- Native MongoDB Node.js driver.
- Proposed database name: `global_sms_v1` (not provisioned and subject to implementation approval).

## Collections

### `admins`
Stores Better Auth-linked administrator authorization and profile metadata if needed. Better Auth collections may be managed by the adapter.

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
  action: "SMS_SUBMIT|SENDER_ID_UPDATE|LOGIN|WEBHOOK_RECEIVED",
  targetType: "sms_message|sender_id|country",
  targetId: "string",
  result: "SUCCESS|FAILURE",
  metadata: {},
  ipHash: "optional hash",
  createdAt: ISODate
}
```

## Indexes and constraints
- `admins`: Better Auth-managed unique indexes plus application authorization fields.
- `countries`: unique `iso2`.
- `sender_ids`: unique compound `{ providerId, countryId, value, type }`; active lookup `{ status, effectiveFrom, effectiveTo }`.
- `sms_messages`: unique `idempotencyKey`; provider lookup `{ providerId, providerMessageId }`; reporting `{ createdAt, status }`.
- `delivery_receipts`: unique compound `{ providerId, eventKey }`; lookup `{ smsMessageId, receivedAt }`.
- `audit_events`: `{ createdAt }` and `{ actorId, createdAt }`.

Unique constraints are enforced only after index creation by MongoDB; application-level checks are not substitutes for uniqueness.

## Relationships
- `sender_ids.countryId -> countries._id`
- `sms_messages.senderIdId -> sender_ids._id`
- `sms_messages.countryId -> countries._id`
- `delivery_receipts.smsMessageId -> sms_messages._id`

## Retention and security
- Retention durations require approval.
- Provider credentials, webhook signing keys, and API secrets are never stored in MongoDB; they are deployment environment secrets. Database records may store provider identifiers, capability evidence references, approval state, and non-secret operational metadata only.
- Database network access is restricted to Vercel/API execution and approved administrators.
- Encryption at rest and TLS are configured by MongoDB Atlas.
- Application credentials use least-privilege Atlas roles.
- Audit events and delivery payload hashes are retained without unnecessary secrets.
- Backups and restore testing follow MongoDB Atlas deployment policy.

