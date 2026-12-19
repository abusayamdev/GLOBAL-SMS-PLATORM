# Business Requirements

Status: Super Admin/invitation baseline and role matrix approved; Phase 2.5 authorization foundation implemented; user-management and invitation workflows pending
Last updated: 2026-12-19

## Target users
- **Super Admin:** manages authorized accounts, invitations, roles, and account status.
- **Admin:** manages SMS operations, contacts/contact groups, Sender IDs, messages, and reports; no user or role management.
- **Operator:** sends SMS, views permitted message history, and uses approved contacts/groups without editing them.
- **Viewer:** read-only permitted dashboard and report access; no sending or data modification.

## Approved role and permission matrix

Use exactly one lowercase internal role identifier per user: `super_admin`, `admin`, `operator`, or `viewer`. Uppercase labels are display names. Permissions are explicit; role names do not imply inherited privileges.

| Capability | SUPER_ADMIN | ADMIN | OPERATOR | VIEWER |
|---|---|---|---|---|
| Users, invitations, roles, account status | Manage; only an existing Super Admin may grant `super_admin` | No access | No access | No access |
| Platform settings and audit history | Manage/view | No access | No access | No access |
| Send SMS | Full access | Manage operations | Send only | No access |
| Message history and reports | Full access | View/manage operations | View permitted operational history | Read-only permitted dashboard/reports; no message content or recipient PII by default |
| Contacts and contact groups | Manage | Manage | Use approved contacts/groups; no edits | No access by default |
| Sender IDs | Manage | Manage | View/use approved Sender IDs only | No access by default |

No role may read secret values or raw invitation tokens. All role changes and sensitive privilege changes require backend authorization; sensitive changes require fresh authentication.

## Business objectives
1. Enable controlled international single-SMS delivery.
2. Display an approved company Sender ID where the destination supports it.
3. Maintain clear evidence of authorization, submission, provider response, and delivery receipts.
4. Prevent use of unapproved Sender IDs or unsupported destinations.
5. Keep the first implementation small enough to operate and support reliably.

## Initial functional requirements

| ID | Requirement |
|---|---|
| BR-01 | An authenticated, authorized Admin or Super Admin shall be able to send a single SMS, subject to the approved role-permission matrix. |
| BR-02 | The system shall require an approved, active Sender ID for the recipient country. |
| BR-03 | The system shall normalize recipient phone numbers into E.164 before provider submission. |
| BR-04 | The system shall identify the country from an explicit country code or normalized number and require a supported configuration. |
| BR-05 | The system shall submit the message directly through the configured Express API for MVP. |
| BR-06 | The system shall store provider confirmation, provider message ID, submission status, and timestamp. |
| BR-07 | The system shall accept delivery receipts through provider-specific webhooks. |
| BR-08 | The system shall store final delivery outcome independently from provider acceptance. |
| BR-09 | The system shall provide duplicate-safe message submission and webhook processing. |
| BR-10 | The system shall not allow public self-registration. New account setup shall be possible only through a valid Super Admin-issued invitation. |
| BR-11 | Provider selection shall be explicit and auditable; provider candidates must not be treated as approved configurations. |
| BR-12 | Country/Sender ID eligibility shall be verified for the selected provider and route before a country is enabled; no global Sender ID support may be assumed. |
| BR-13 | Provider acceptance shall be distinct from delivery confirmation, and provider callbacks shall be verified and processed idempotently. |
| BR-14 | Only a Super Admin shall be able to invite users, revoke pending invitations, manage account status, or assign privileged roles. |
| BR-15 | Invitation tokens shall be cryptographically random (minimum 256 bits), single-use, time-limited, revocable, stored only as hashes, and bound to invitee email and assigned role; email verification is required and the invited user sets their own password. Default expiry is 48 hours and configurable. |
| BR-16 | Users shall not assign or elevate their own roles. Only an existing Super Admin may assign roles, including granting Super Admin. |
| BR-17 | The system shall prevent concurrent account changes from removing or demoting the last active Super Admin. |
| BR-18 | Invitations, role changes, account status changes, Super Admin grants/bootstrap, and other privileged actions shall be audited without storing passwords or raw invitation tokens. Initial audit retention target is one year, configurable and subject to legal/regulatory requirements. |
| BR-19 | Deactivating an account shall block future login and revoke its active sessions. |
| BR-20 | Sensitive privilege changes shall require fresh authentication. |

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

## User access workflow
1. A Super Admin issues an invitation for an approved role.
2. The system creates a high-entropy token, stores only its hash, and sets an expiration.
3. The invited person sets their password and completes account setup only when the token is valid, unused, unexpired, unrevoked, and bound to the invited email.
4. The invitation is consumed atomically with account creation; a replay or concurrent redemption is rejected.
5. Super Admin account/role changes and invitation events are written to audit history.

Implementation status (Phase 2.7): steps 1–3 and single-use consumption are implemented through `/signup` and `POST /api/v1/invitations/redeem` (see API_SPECIFICATION.md). Account creation, invitation consumption, and audit writes are sequenced by the Option A state machine with fail-closed `recovery_required` reconciliation rather than a claimed cross-collection transaction (D-019); live replica-set verification is pending. Email verification is mandatory before sign-in, and production redemption additionally requires a configured email provider, which is not yet selected.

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

## User-management implementation questions
- Select the invitation email delivery service and define delivery failure/retry behavior and whether multiple pending invitations per email are allowed.
- Define access to message content/recipient PII for Admin/Operator and the exact permitted contact/group data fields.
- Verify how email verification interacts with invitation redemption while public self-registration remains disabled.
- Verify the Better Auth-compatible atomic redemption, fresh-auth, deactivation/session-revocation, and offline bootstrap mechanisms before implementation.
- Approve the isolated staging database before any live authentication verification.

