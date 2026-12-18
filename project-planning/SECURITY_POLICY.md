# Security Policy

Status: Planning — awaiting approval  
Last updated: 2026-12-19

## Authentication
- Better Auth secure session authentication with the MongoDB adapter.
- Public registration is disabled.
- Exactly one initial admin identity is provisioned through an approved administrative process.
- Sessions use secure cookies and require server-side authorization checks for protected routes.
- Logout and session revocation must be supported.

## API protection
- Protected send and configuration routes require valid admin sessions.
- CORS is allowlisted to approved frontend origins.
- CSRF/origin protections apply to session-cookie mutations.
- Rate limiting covers send, login, and webhook abuse.
- Payload size limits and timeout limits are configured.
- Request IDs support traceability.

## Input validation
- Native JavaScript validators are used; no Zod/Joi/ORM validation dependency is approved.
- Recipient numbers are validated and normalized to E.164.
- Country and Sender ID combinations are independently authorized.
- Message encoding and segment count are calculated before submission.
- Object IDs are validated before database queries.
- Provider payloads are schema-checked before normalization.

## Secrets management
- MongoDB URI, Better Auth secret, provider credentials, and webhook secrets are environment variables.
- Secret values are not logged or returned in API responses.
- Separate development, staging, and production values are recommended.
- Provider credential rotation must be possible without source changes.
- Twilio credentials are server-only deployment environment variables: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`; if API-key authentication is chosen, `TWILIO_API_KEY_SID` and `TWILIO_API_KEY_SECRET`. Do not commit values or expose them to frontend code. Credentials have not been configured.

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
- Log admin authentication, send attempts, send results, Sender ID changes, and configuration changes.
- Log request ID, actor, action, target, timestamp, and safe outcome metadata.
- Do not log raw recipient numbers, message text, credentials, or full provider secrets.
- Hash recipient identifiers for operational correlation where possible.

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
- Send endpoint validation tests.
- Idempotency tests.
- Webhook signature, replay, and malformed payload tests.
- Injection and NoSQL injection tests.
- Secret and log redaction tests.
- Dependency and package review.
- Production configuration review.

## Incident response
- Disable affected provider credential or Sender ID configuration.
- Revoke active admin sessions if credential compromise is suspected.
- Investigate audit events and delivery receipts.
- Rotate secrets and review external access.
- Record root cause and corrective action.

