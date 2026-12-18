# Development Roadmap

Status: Planning reconciled; implementation paused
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
- Single administrator authorization.
- CSRF/origin and cookie configuration.
- Authentication tests.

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
- Additional roles and dashboards.
- Subscriptions and wallets.
- Multi-tenancy.
- Advanced analytics.

