# API Specification

Status: Planning — awaiting approval  
Last updated: 2026-12-19

## API conventions
- Base path: `/api/v1`
- JSON request and response bodies.
- Standard HTTP status codes.
- UTC ISO 8601 timestamps.
- CORS limited to the approved frontend origins.
- Express rate limiting is required for admin send and authentication-sensitive routes.

## Versioning
Initial and future breaking changes use `/api/v1`. Additive fields do not change the version. An endpoint is deprecated only with a documented sunset period.

## Authentication
- Better Auth session cookie for `/api/v1/admin/*`.
- 401 for no valid session.
- 403 for authenticated users without administrator authorization.
- CSRF/origin protection is required for cookie-authenticated state changes.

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

## Planned endpoints

| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| POST | `/api/v1/admin/sms/send` | Submit a single SMS | Admin |
| GET | `/api/v1/admin/sms/:id` | Read message status | Admin |
| GET | `/api/v1/admin/sms` | Paginated message history | Admin |
| GET | `/api/v1/admin/countries` | List enabled countries | Admin |
| GET | `/api/v1/admin/countries/:iso2/sender-ids` | List active approved Sender IDs | Admin |
| POST | `/api/v1/webhooks/sms/:provider/delivery` | Receive provider delivery receipt | Provider signature |

## Implemented foundation endpoint
- `GET /api/v1/health` is a temporary foundation health check.
- It returns the `{"data":{"status":"ok"}}` success shape and is not an authentication or SMS endpoint.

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

