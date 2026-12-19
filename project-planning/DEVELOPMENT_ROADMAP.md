# Development Roadmap

Status: Phase 2.3 Better Auth compatibility findings documented; implementation paused pending isolated verification and phase approval
Last updated: 2026-12-19

## Approved sequence
1. Workspace inspection — complete.
2. Business analysis — complete for initial scope.
3. Business documentation — complete for review.
4. System architecture — complete for review.
5. Database design — complete for review.
6. API contract design — complete for review.
7. Security and compliance planning — complete for review.
8. Development roadmap — complete for review.
9. Documentation review and approval — approved for existing structure and planning source of truth.
10. Project foundation — complete for the initial scaffold and health endpoint.
11. Authentication.
12. Admin dashboard.
13. Country and Sender ID management.
14. SMS provider integration.
15. Single-SMS implementation.
16. Delivery tracking.
17. Reports and analytics.
18. Testing and security review.
19. Production deployment.

## Phase 10 foundation gate
Before implementation, establish:
- Existing Next.js application or explicitly approved initialization decision.
- Backend package/configuration.
- Environment variable contract.
- MongoDB Atlas and Vercel project structure.
- Better Auth package version and MongoDB compatibility check.
- Test and lint scripts.

## Phase 11 authentication gate
- Public registration disabled.
- Secure Better Auth session configuration.
- Super Admin-governed, invitation-only account access.
- The current single-admin authorization remains implemented and must be replaced with the approved four-role model.
- Invitation redemption must be atomic, email-verified, single-use, and must not enable public self-registration.
- Backend permissions and frontend visibility must follow the approved role matrix; frontend checks are not authorization.
- Better Auth 1.7.31 source supports custom access control and Mongo transactions; the custom invitation/account-creation transaction still requires an isolated integration test.
- Do not add JWT authentication or the Better Auth JWT plugin; retain database-backed Better Auth sessions.
- Do not begin invitation implementation until the shared-transaction extension method, required direct dependency (if any), email delivery, session-after-verification behavior, and fresh-auth policy are approved.
- CSRF/origin and cookie configuration.
- Authentication tests.

### Recommended authentication implementation sequence after approval
1. In isolated replica-set staging, prove the pinned Better Auth transaction integration can atomically consume an invitation and create the user/credential; verify rollback, collision, and retry behavior before building UI.
2. Confirm invitation/audit/security-state schema and required indexes; gate application readiness on unique-index success.
3. Configure the four scalar roles and explicit backend permission map; keep `adminUserIds` empty and block built-in Admin HTTP routes.
4. Implement offline Super Admin bootstrap, shared last-Super-Admin guard, audit writes, deactivation/session revocation, and step-up authorization.
5. Implement invitation create/resend/revoke and after-commit delivery; ensure raw token is never persisted or logged.
6. Implement invitation redemption and required email verification, preserving `disableSignUp: true`; establish session only after verified email according to the approved flow.
7. Add token-aware `/signup`, permission-based navigation/route gates, session/logout handling, and safe failure states.
8. Complete the focused role, invitation-race, rollback, verification, session, deactivation, audit, and bootstrap tests before a security review.

## MVP implementation order
1. Shared validation and error utilities.
2. MongoDB connection.
3. Better Auth integration.
4. Country/Sender ID repositories and admin reads.
5. Provider adapter interface and one explicitly selected provider implementation.
6. Send endpoint and idempotency.
7. Webhook verification and receipt processing.
8. Admin send/status UI.
9. Test suite and security review.

## Provider decision gate
- Provider choice is approved: Twilio Programmable Messaging API for initial Single SMS; Messaging Services may be used when sender-pool behavior is verified.
- Before Phase 14 implementation, separately approve implementation scope and verify Twilio account access, Bangladesh and other intended-country routes, sender registration, intended use case, current per-segment/carrier costs, and operational support.
- Do not enable a country or assume a Sender ID approval based on provider selection.
- Recheck provider documentation and package compatibility at installation time; the Twilio Node.js SDK is not currently installed.

## Deferred work
- Bulk SMS.
- Campaign scheduling.
- Contacts and opt-outs.
- Work queues and workers.
- Redis or cache.
- Phase 2.2 role/access and account-management policy (approved; implementation pending).
- Phase 2.3 compatibility investigation (source review complete; custom transaction integration and email/session flow remain unverified).
- Contacts/contact groups remain deferred features; Admin management and Operator use-only permissions are approved for their eventual implementation.
- Subscriptions and wallets.
- Multi-tenancy.
- Advanced analytics.

