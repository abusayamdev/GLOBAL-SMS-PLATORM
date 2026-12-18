# Business Requirements

Status: Planning — awaiting approval  
Last updated: 2026-12-19

## Target users
- An authorized company administrator who sends business SMS and reviews delivery status.

## Business objectives
1. Enable controlled international single-SMS delivery.
2. Display an approved company Sender ID where the destination supports it.
3. Maintain clear evidence of authorization, submission, provider response, and delivery receipts.
4. Prevent use of unapproved Sender IDs or unsupported destinations.
5. Keep the first implementation small enough to operate and support reliably.

## Initial functional requirements

| ID | Requirement |
|---|---|
| BR-01 | The system shall allow one authenticated admin to send a single SMS. |
| BR-02 | The system shall require an approved, active Sender ID for the recipient country. |
| BR-03 | The system shall normalize recipient phone numbers into E.164 before provider submission. |
| BR-04 | The system shall identify the country from an explicit country code or normalized number and require a supported configuration. |
| BR-05 | The system shall submit the message directly through the configured Express API for MVP. |
| BR-06 | The system shall store provider confirmation, provider message ID, submission status, and timestamp. |
| BR-07 | The system shall accept delivery receipts through provider-specific webhooks. |
| BR-08 | The system shall store final delivery outcome independently from provider acceptance. |
| BR-09 | The system shall provide duplicate-safe message submission and webhook processing. |
| BR-10 | The system shall expose no public registration or general user creation. |
| BR-11 | Provider selection shall be explicit and auditable; provider candidates must not be treated as approved configurations. |
| BR-12 | Country/Sender ID eligibility shall be verified for the selected provider and route before a country is enabled; no global Sender ID support may be assumed. |
| BR-13 | Provider acceptance shall be distinct from delivery confirmation, and provider callbacks shall be verified and processed idempotently. |

## User workflow
1. Administrator signs in.
2. Administrator selects or enters the recipient country.
3. Administrator enters the recipient phone number and message.
4. Platform validates authentication, destination, Sender ID, recipient, message length, and request limits.
5. Platform creates an internal `PENDING_SUBMISSION` message record.
6. Platform calls the selected provider adapter.
7. Platform records provider acceptance or rejection.
8. Platform receives and records delivery receipts.
9. Administrator sees the latest verified status and provider/reason codes.

## SMS sending policies
- Sending is permitted only for an approved business use case.
- A provider acceptance response means only queued/accepted, not delivered.
- Provider-specific final states remain unchanged if later webhook payloads are weaker or ambiguous.
- Failed or rejected sends must preserve provider error details with secrets excluded.
- Retrying creates a new provider submission or is governed by a documented idempotency record; no duplicate user action should silently create two deliveries.

## Sender ID policies
- Sender ID availability is unverified until confirmed for the destination country and the selected provider route.
- Numeric fallback must not occur without explicit approved configuration.
- Sender ID records must include country, provider, approval status, approved text/value, effective dates, and evidence/source.
- Expired or unapproved Sender IDs are not selectable.

## Country support policies
- No country is implicitly supported.
- Country support is enabled through a verified provider capability/configuration record.
- Carrier restrictions and local routing rules may change; configuration must include last-verification date and source.

## Provider selection policies
- Provider-independent adapter interface.
- First eligible enabled provider route for the country and Sender ID.
- Provider choice must be deterministic and auditable.
- Cost and support weight are implementation policy only after verified provider capabilities exist.
- Twilio Programmable Messaging API is the approved primary provider for the initial single-SMS integration. Use Twilio Messaging Services where the configured sender pool is appropriate and does not bypass sender eligibility checks.
- Vonage and Infobip remain future candidates only, not active integrations.
- Bangladesh requires additional route and sender verification. Twilio's current country guideline reports one-way SMS only and mandatory registered alphanumeric sender IDs for Grameenphone, Robi/Axiata, and Teletalk.
- Country enablement and each sender's approval remain separate decisions; the provider selection does not imply universal country coverage or Sender ID approval.

## Out of scope assumptions
No jurisdiction-specific legal requirement is invented. Applicable consent and opt-out obligations, including Twilio's Alphanumeric Sender ID opt-in and opt-out guidance, must be reviewed before a destination/use case is enabled. An automated consent/contact-management feature, campaigns, bulk messaging, and customer pricing remain out of initial scope unless separately approved.

