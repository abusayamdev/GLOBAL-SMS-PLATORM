# Project Overview

Status: Master architecture & migration plan approved for planning (2026-12-19 pivot to public registration + three roles); implementation not yet started — see DEVELOPMENT_ROADMAP.md Phase 1 gate
Last updated: 2026-12-19

## Vision
Provide a secure, auditable, provider-independent Global SMS Management SaaS platform where anyone can register as a normal user, manage their own SMS operations, and where Admin and Super Admin roles operate/monitor the platform under strict server-side authorization.

## Mission
Deliver a maintainable MVP that verifies country and Sender ID eligibility before submission, records provider and delivery outcomes accurately, isolates every user's data by server-verified ownership, and avoids complexity that is not required for initial single-SMS delivery.

## Initial users (target three-role model; supersedes the Phase 2.5 four-role model)
- **User (`user`):** default role for every public registration, assigned server-side; full management of their *own* contacts, groups, Sender IDs, messages, and reports. Never sees administrative features.
- **Admin (`admin`):** platform operations/monitoring (SMS activity, delivery, reports, Sender ID operations); cannot manage users/roles, promote/demote, or access Super Admin APIs.
- **Super Admin (`super_admin`):** highest authority, created only via the secure offline bootstrap; user/role/status management, platform monitoring/settings, audit review. Last active Super Admin cannot be demoted/deactivated.
- Each user has exactly one role, re-verified from the server session/database on every request; frontend visibility is never authorization. Legacy mapping (Phase 1 migration): `operator` and `viewer` accounts become `user` (permissions re-scoped to ownership-based user permissions); existing `admin`/`super_admin` keep their role identifiers with redefined permission sets.

## Initial product scope
- Public self-registration (name/email/password) with server-assigned default role `user`; invitation-only registration/redemption are superseded (D-021) and removed from active code/routes in Phase 1.3 (D-024).
- One Better Auth system (database-backed sessions, secure cookies); login redirects by server-verified role to the User, Admin, or Super Admin dashboard.
- Account activation enforcement: deactivated accounts cannot sign in or keep usable sessions.
- Super Admin user management APIs/UI (list/search/filter, promote/demote, activate/deactivate, audit).
- Role-authorized, ownership-isolated single-SMS sending; contacts/groups; Sender ID submission/status.
- Country and approved Sender ID configuration.
- Provider-independent SMS adapter architecture (mock adapter for local/tests until real credentials exist).
- Submission status and delivery receipt tracking.
- Audit logging and operational reporting.
- MongoDB Atlas persistence; local development against a dedicated development database first, production deployment only after local completion (see SYSTEM_ARCHITECTURE.md).

## Explicit exclusions
- Organizations/teams/sub-accounts (single-user accounts with strict ownership isolation only).
- Subscriptions, wallets, or billing customers in the MVP core (usage records kept for future billing; balances only if a later approved phase adds them).
- Bulk SMS/campaigns in the MVP core (deferred to an optional later phase after single-SMS is proven).
- Persistent queues, Redis, BullMQ, or dedicated workers.
- Artificial delivery confirmation or mocked production provider responses.
- Public Super Admin creation endpoints of any kind.

## Verified/current assumptions
- Better Auth 1.7.31's MongoDB adapter supports transactions when passed the existing `MongoClient`; legacy invitation transaction design was removed in Phase 1.3 and account creation uses Better Auth's documented public sign-up behind the signup gate. Live MongoDB runtime behavior remains untested. [Official MongoDB adapter documentation](https://better-auth.com/docs/adapters/mongo)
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

## Current foundation status (inspected 2026-12-19)
- The workspace has separate `client/`, `server/`, and `project-planning/` directories (PNPM separate manifests; no root workspace).
- Implemented and unit-tested (backend suite 114/114): Better Auth 1.7.31 email/password with MongoDB adapter, database sessions, secure cookies; login page and protected `/admin` placeholder with server-verified session; four-role (`super_admin`/`admin`/`operator`/`viewer`) permission catalogue and middleware; Super Admin invitation management, gated redemption signup, and recovery (Phases 2.5–2.7.3, D-014…D-020); offline Super Admin bootstrap script (unexecuted). **All invitation/registration behavior above is superseded by D-021 and slated for Phase 1 migration.**
- Not implemented: public registration, three-role dashboards and login redirection, user-management APIs, account activation/deactivation APIs, contacts/groups/Sender IDs/SMS/report APIs, provider adapters/webhooks, global audit UI/workflows. Live MongoDB authentication behavior was never run against a real database in this workspace (no local replica set existed; guards prepared).
- Deployment code is Vercel-ready (D-020) but per the master plan development is local-first against Atlas; hosting choice is deferred until the application is complete.

## Open decisions for upcoming phases
- Phase 1 migration details: disposition of existing `operator`/`viewer` accounts and the `ADMIN_EMAIL` transitional restriction; whether invitation collections/data are archived or dropped (requires Atlas dev-database inventory first).
- Email verification timing: required only once a real provider is configured and tested; until then registration must not claim verification or block login on an unsent email.
- Admin platform-visibility scope (which user-owned data Admin may view for operations) and field-level PII rules.
- Initial destination countries, Twilio (previously approved primary candidate, D-011) account access, route capability and pricing evidence, Sender ID approvals.
- Whether five-minute session-age freshness suffices or a password challenge is required for sensitive operations; audit-retention implementation.
- Dedicated Atlas development database provisioning (e.g. `global_sms_development`) and separate production database; network/IP allow-list handling for local development.
- Jurisdiction-specific consent, opt-out, and regulatory requirements.

