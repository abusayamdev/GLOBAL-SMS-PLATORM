# Project Overview

Status: Planning reconciled; implementation paused until next phase approval
Last updated: 2026-12-19

## Vision
Provide one authorized administrator with a secure, auditable, and provider-independent platform for sending approved Sender ID SMS to international destinations.

## Mission
Deliver a maintainable MVP that verifies country and Sender ID eligibility before submission, records provider and delivery outcomes accurately, and avoids complexity that is not required for initial single-SMS delivery.

## Initial users
- **Authorized administrator:** sole human role in version 1. The public and all employee/customer/reseller dashboards are excluded.

## Initial product scope
- Secure session-based admin authentication.
- Admin-only single-SMS sending.
- Country and approved Sender ID configuration.
- Provider-independent SMS adapter architecture.
- Submission status and delivery receipt tracking.
- Audit logging and operational reporting.
- MongoDB Atlas persistence.
- Next.js App Router frontend on Vercel.
- Express.js API on Vercel Serverless Functions.

## Explicit exclusions
- Public registration.
- Multiple administrators or role systems.
- Customer, reseller, and employee portals.
- Subscriptions, wallets, or billing customers.
- Multi-tenancy.
- Bulk SMS and campaigns.
- Persistent queues, Redis, BullMQ, or dedicated workers.
- Artificial delivery confirmation or mocked production provider responses.

## Verified/current assumptions
- Better Auth supports MongoDB through `mongodbAdapter(db, { client })`, requires MongoDB 4.2 or later, and can create indexes asynchronously. Advanced database joins require Better Auth 1.4.0 or later. [Official MongoDB adapter documentation](https://better-auth.com/docs/adapters/mongo)
- Vercel supports Node.js serverless functions and deployment of Express applications as a shared function. [Official Vercel Node.js documentation](https://vercel.com/docs/functions/runtimes/node-js)
- Vonage documents provider delivery receipts and distinguishes queued acceptance from final delivery. [Official Vonage DLR guide](https://developer.vonage.com/en/messaging/sms/guides/delivery-receipts)
- Country and route Sender ID rules are provider-specific and must be confirmed against an active provider account.
- Twilio Programmable Messaging API is the approved primary provider for the initial Single SMS integration. Twilio Messaging Services may be used where the configured sender pool is appropriate. Vonage and Infobip remain future candidates, not active integrations.
- Twilio's official Bangladesh guideline reports one-way SMS only, and registered alphanumeric sender IDs for full coverage (registration required on Grameenphone, Robi/Axiata, and Teletalk). This must be confirmed again for the actual provider account and routes; no project Sender ID approval is claimed.

## Success criteria
- An authenticated administrator can submit one SMS to a normalized recipient.
- The platform rejects unsupported or unapproved country/Sender ID combinations.
- Every provider submission records the provider message identifier and provider acceptance independently of final delivery.
- Delivery receipts update a single message record and are idempotently processed.
- No production SMS or delivery state is fabricated.

## Current foundation status
- The workspace has separate `client/`, `server/`, and `project-planning/` directories.
- `client/` contains a Next.js App Router TypeScript application using Tailwind CSS.
- `server/` contains an Express.js ES Module foundation with only an API health route.
- MongoDB collections, Better Auth, SMS provider integration, webhooks, authentication, and the admin UI are not implemented.
- The Next.js default starter UI remains unchanged.
- shadcn/ui, Lucide React, Recharts, and other future UI dependencies are not currently installed.
- No environment files, Vercel configuration, MongoDB Atlas cluster, or provider configuration are present.

## Missing decisions requiring approval
- Root PNPM workspace or package management restructure.
- Initial destination countries, Twilio account access, and route-specific capability evidence.
- Supported country and approved Sender ID evidence.
- Better Auth package/version and initial administrator provisioning method.
- MongoDB Atlas cluster, database name, network, and retention configuration.
- Jurisdiction-specific consent, opt-out, and regulatory requirements.

