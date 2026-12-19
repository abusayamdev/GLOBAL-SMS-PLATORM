# Project Overview

Status: Phase 2.5 RBAC foundation implemented; invitation transaction verification and live database behavior remain blocked/unverified
Last updated: 2026-12-19

## Vision
Provide a Super Admin-governed, secure, auditable, provider-independent platform for authorized users to send approved Sender ID SMS to international destinations.

## Mission
Deliver a maintainable MVP that verifies country and Sender ID eligibility before submission, records provider and delivery outcomes accurately, and avoids complexity that is not required for initial single-SMS delivery.

## Initial users
- **Super Admin (`super_admin`):** full platform administration, including invitations, user/role/status management, settings, audit logs, and operations.
- **Admin (`admin`):** manages SMS operations, contacts/groups, Sender IDs, messages, and reports; no user or role management.
- **Operator (`operator`):** sends SMS and views permitted history; may use approved contacts/groups but cannot edit them.
- **Viewer (`viewer`):** read-only dashboard/reports; message content and recipient PII are denied by default.
- Each user has exactly one role with explicit permissions and no implicit role hierarchy. The complete approved matrix is in `BUSINESS_REQUIREMENTS.md`.

## Initial product scope
- Secure session-based admin authentication.
- Invitation-only account setup; public self-registration is excluded.
- Super Admin user and role management (approved requirement; authorization foundation exists, but management APIs/UI remain unimplemented).
- Role-authorized single-SMS sending.
- Country and approved Sender ID configuration.
- Provider-independent SMS adapter architecture.
- Submission status and delivery receipt tracking.
- Audit logging and operational reporting.
- MongoDB Atlas persistence.
- Next.js App Router frontend on Vercel.
- Express.js API on Vercel Serverless Functions.

## Explicit exclusions
- Public self-registration; invitations are required for new accounts.
- Customer, reseller, and employee portals.
- Subscriptions, wallets, or billing customers.
- Multi-tenancy.
- Bulk SMS and campaigns.
- Persistent queues, Redis, BullMQ, or dedicated workers.
- Artificial delivery confirmation or mocked production provider responses.

## Verified/current assumptions
- Better Auth 1.7.31's MongoDB adapter supports transactions when passed the existing `MongoClient`; the invitation and account writes must use the same transaction. The exact custom endpoint integration has not been runtime-tested. [Official MongoDB adapter documentation](https://better-auth.com/docs/adapters/mongo)
- Vercel supports Node.js serverless functions and deployment of Express applications as a shared function. [Official Vercel Node.js documentation](https://vercel.com/docs/functions/runtimes/node-js)
- Vonage documents provider delivery receipts and distinguishes queued acceptance from final delivery. [Official Vonage DLR guide](https://developer.vonage.com/en/messaging/sms/guides/delivery-receipts)
- Country and route Sender ID rules are provider-specific and must be confirmed against an active provider account.
- Twilio Programmable Messaging API is the approved primary provider for the initial Single SMS integration. Twilio Messaging Services may be used where the configured sender pool is appropriate. Vonage and Infobip remain future candidates, not active integrations.
- Twilio's official Bangladesh guideline reports one-way SMS only, and registered alphanumeric sender IDs for full coverage (registration required on Grameenphone, Robi/Axiata, and Teletalk). This must be confirmed again for the actual provider account and routes; no project Sender ID approval is claimed.

## Success criteria
- An authenticated, authorized Admin or Super Admin can submit one SMS to a normalized recipient.
- The platform rejects unsupported or unapproved country/Sender ID combinations.
- Every provider submission records the provider message identifier and provider acceptance independently of final delivery.
- Delivery receipts update a single message record and are idempotently processed.
- No production SMS or delivery state is fabricated.

## Current foundation status
- The workspace has separate `client/`, `server/`, and `project-planning/` directories.
- `client/` contains a Next.js App Router TypeScript application using Tailwind CSS.
- The landing page, login UI, informational `/signup` page, protected `/admin` placeholder, and Better Auth/Express authentication foundation are implemented.
- The backend now defines the four approved roles and explicit permissions, configures Better Auth custom ACL roles, and applies server-side checks to the protected role-aware session endpoint. `ADMIN_EMAIL` remains a transitional restriction for `admin` only. User-management APIs, invitations, operational SMS APIs, and persistent audit workflows are not implemented.
- Public sign-up remains disabled; `/signup` does not accept tokens or create accounts.
- Better Auth 1.7.31 source confirms custom access-control roles, `disableSignUp` enforcement, Mongo transaction support, and that email-verification-required sign-up does not immediately create a session. Phase 2.5 custom roles/middleware are implemented and unit-tested; the invitation transaction harness remains unverified against a real replica set, and verification email delivery is not implemented.
- MongoDB connection, authentication collection/index creation, and real login/session behavior have not been verified against an isolated staging database.
- SMS sending, provider adapters, webhooks, country enablement, and Sender ID approval are not implemented.

## Missing decisions requiring approval
- Root PNPM workspace or package management restructure.
- Initial destination countries, Twilio account access, and route-specific capability evidence.
- Supported country and approved Sender ID evidence.
- Better Auth-compatible invitation-only account creation while public sign-up remains disabled; atomic redemption and email-verification integration.
- Whether a five-minute session-age freshness check is sufficient or a password challenge is required; transactional last-active-Super-Admin enforcement for future role/status APIs; account deactivation/session revocation; live offline bootstrap verification; and audit-retention implementation.
- Invitation email provider/failure behavior, duplicate pending-invitation policy, and remaining field-level PII access.
- Safe isolated staging MongoDB target for live verification.
- MongoDB Atlas cluster, database name, network, and retention configuration.
- Jurisdiction-specific consent, opt-out, and regulatory requirements.

