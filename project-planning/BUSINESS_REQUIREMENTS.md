# Business Requirements

Status: Public registration with three roles (`user`/`admin`/`super_admin`) is implemented (Phase 1.1–1.2.1); the legacy invitation-only workflow and its APIs were removed in Phase 1.3 (D-024); operational SMS/user-management features remain future phases
Last updated: 2026-12-19

## Target users (master plan)
- **User (`user`):** anyone who self-registers; manages only their own SMS operations and data.
- **Admin (`admin`):** platform SMS operations/monitoring; no user or role management, cannot change own role.
- **Super Admin (`super_admin`):** user/role/status management, platform settings/monitoring, audit review; created only via offline bootstrap; last active Super Admin protected.

> Historical four-role model (`super_admin`/`admin`/`operator`/`viewer`, invitation-only) below is superseded by D-021 for all new work; invitation functionality was removed from active code in Phase 1.3 (D-024) and legacy `operator`/`viewer` accounts migrate to `user`. The active permission matrix is D-023 as amended by D-024 (16 permissions; legacy `invitations.manage` removed).

## Target users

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

No role may read secret values or credential material. All role changes and sensitive privilege changes require backend authorization; sensitive changes require fresh authentication. Invitation tokens belong to the removed legacy workflow (Phase 1.3) and are no longer accepted anywhere.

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
| BR-10 | ~~No public self-registration; invitation-only setup.~~ **Superseded by D-021:** anyone may register publicly (name/email/password); the server assigns default role `user` and never accepts a role from registration input. |
| BR-11 | Provider selection shall be explicit and auditable; provider candidates must not be treated as approved configurations. |
| BR-12 | Country/Sender ID eligibility shall be verified for the selected provider and route before a country is enabled; no global Sender ID support may be assumed. |
| BR-13 | Provider acceptance shall be distinct from delivery confirmation, and provider callbacks shall be verified and processed idempotently. |
| BR-14 | Only a Super Admin shall manage account status or assign privileged roles. (Legacy invitation duties were removed in Phase 1.3; no invitation APIs remain.) |
| BR-15 | ~~Invitation tokens…~~ **Superseded by D-021 and removed in Phase 1.3 (D-024):** no invitation tokens, validation, redemption, recovery, or invitation-management workflows remain active. Email verification becomes required only when a real delivery provider is configured and tested. |
| BR-16 | Users shall not assign or elevate their own roles. Only an existing Super Admin may assign roles, including granting Super Admin. Public registration always yields `user`. |
| BR-17 | The system shall prevent concurrent account changes from removing or demoting the last active Super Admin. |
| BR-18 | Role changes, account status changes, Super Admin grants/bootstrap, and other privileged actions shall be audited without storing passwords or raw secrets. Initial audit retention target is one year, configurable and subject to legal/regulatory requirements. (Historical invitation audit design was removed with the invitation system in Phase 1.3.) |
| BR-19 | Deactivating an account shall block future login and revoke its active sessions. |
| BR-20 | Sensitive privilege changes shall require fresh authentication. |
| BR-21 | After login, the server-verified role shall route `user` → User Dashboard, `admin` → Admin Dashboard, `super_admin` → Super Admin Dashboard; each dashboard route and API is independently authorized server-side, with safe handling of deactivated accounts and missing/invalid roles and no redirect loops. |
| BR-22 | Every user-owned resource (contacts, groups, Sender IDs, messages, reports, usage) shall be isolated by authenticated owner identity; cross-user reads/writes/deletes via forged IDs shall be rejected. |
| BR-23 | Normal users shall receive full management of their own SMS operations (send, history, delivery/failed views, search/filter) without administrative features. |
| BR-24 | Admin shall operate/monitor platform SMS activity, delivery, and reports under explicit backend permissions, without user/role management or self-promotion. |
| BR-25 | Super Admin user management shall support search/filter by role/status, promote User→Admin, demote Admin→User, and activate/deactivate accounts, protecting the last active Super Admin from demotion/deactivation; all such actions are audit-logged. |
| BR-26 | Deactivated accounts shall be blocked from sign-in and their existing sessions revoked/unusable on protected resources. |
| BR-27 | Development shall run locally (Next.js + Express on the developer machine) against a dedicated MongoDB Atlas development database, separate from any production database; deployment occurs only after local completion and explicit approval. |
| BR-28 | SMS sending shall go through a provider-independent adapter; with no real credentials, only clearly-identified mock behavior may be used in local development/automated tests, and no real delivery may be claimed. |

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

## User access workflow (master plan; supersedes the invitation workflow)
1. Anyone registers publicly with name, email, and password (confirmation enforced); the server assigns role `user` and ignores/rejects any client-supplied role.
2. The new user signs in; the server resolves the persisted role on every request and routes to the matching dashboard (`/user`, `/admin`, `/super-admin` — exact paths finalized in Phase 1).
3. Normal users manage only their own resources (ownership enforced server-side on every query/mutation).
4. Super Admins promote/demote users and activate/deactivate accounts via user-management APIs; the last active Super Admin is protected; deactivation revokes sessions.
5. Role/status changes and sensitive actions are audit-logged without passwords, hashes, tokens, or secrets.
6. Email verification is required only after a real provider is configured and tested; until then no verification email is claimed sent.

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

