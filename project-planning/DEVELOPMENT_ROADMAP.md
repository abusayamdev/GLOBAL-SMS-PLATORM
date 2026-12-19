# Development Roadmap

Status: Phase 1.5 live development login persistence verified against owner-approved `GLOBALMessage` (real registration/login/session/logout, collections/indexes, role redirects); environment separation and CLI Super Admin setup prepared; production remains separate/unconfigured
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

## Master-plan implementation phases (2026-12-19; supersedes the Phase 2.x sequence below for new work)
Development is local-first against a dedicated Atlas development database; each phase stops for approval. Historical Phase 2.x records below are preserved.
1. **Phase 1 — Auth migration foundation:** public registration with server-assigned `user` role (done, Phase 1.1); three-role model + permission catalogue (done, Phase 1.2/1.2.1); legacy invitation system removed (done, Phase 1.3 / D-024); unified login/auth-aware navigation/public access/server-side role route protection (done, Phase 1.4 / D-025); development/production environment separation, explicit target validation, database-first rules and secure CLI Super Admin setup (prepared, Phase 1.5A / D-026); live development MongoDB Atlas authentication persistence verification (verified, Phase 1.5 / D-027 against owner-approved `GLOBALMessage`; production unconfigured); activation enforcement + session revocation (pending); conditional email-verification wiring (provider-gated, conditional logic done); regression + security tests (done for implemented scope).
2. **Phase 2 — Super Admin user management:** list/search/filter, promote/demote, activate/deactivate, last-Super-Admin invariant, audit UI/API.
3. **Phase 3 — User dashboard shell:** protected `/user` layout/navigation, overview, profile/password/session settings.
4. **Phase 4 — Contacts & contact groups:** owner-scoped CRUD + import where supported.
5. **Phase 5 — Sender IDs:** owner submission/status workflow and approval registry.
6. **Phase 6 — SMS core:** provider-independent adapter (+ mock for local/tests), single-SMS send, message records, delivery webhooks, usage records.
7. **Phase 7 — History & reports:** message history/search/filters, delivery/failed views, date-based reports, export.
8. **Phase 8 — Admin dashboard:** platform SMS/delivery operations and analytics within Admin permissions.
9. **Phase 9 — Super Admin platform:** monitoring, settings, audit review surfaces.
10. **Phase 10 — Hardening & deployment prep:** Atlas integration tests, security re-audit, separate production database, hosting decision (frontend Vercel; backend host chosen then), production smoke tests. No deployment before explicit approval.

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
- Phase 2.5 implements the four-role permission catalogue, custom Better Auth ACL roles, centralized Express checks for the current protected endpoint, frontend permission utilities, and offline bootstrap preparation.
- `ADMIN_EMAIL` remains a transitional restriction for the `admin` role. No account has been promoted, and no existing restriction has been silently removed.
- Invitation redemption must be atomic, email-verified, single-use, and must not enable public self-registration.
- Phase 2.7 implements invitation redemption/signup with the fail-closed Better Auth gate (D-019): server-side `signUpEmail` inside a lease-bound reservation, Express-level block on direct HTTP sign-up, server-assigned invitation roles, mandatory email verification with explicit post-verification sign-in, and Super Admin recovery reconciliation. Unit/API tests pass; replica-set integration and production email delivery are not yet verified/configured.
- Backend permissions and frontend visibility must follow the approved role matrix; frontend checks are not authorization.
- Better Auth 1.7.31 source supports custom access control and Mongo transactions; the Phase 2.4 harness uses undocumented transaction-context helpers, and its real replica-set integration remains blocked. Do not treat invitation atomicity as verified.
- Do not add JWT authentication or the Better Auth JWT plugin; retain database-backed Better Auth sessions.
- The Super Admin bootstrap script is dry-run by default and has not been run. No MongoDB database was contacted or changed in Phase 2.5.
- Resolve the Better Auth transaction integration/support risk and obtain explicit approval before starting the Invitation State Machine.
- CSRF/origin and cookie configuration.
- Current RBAC/auth configuration tests pass; live session, bootstrap, and database behavior remain unverified.

### Recommended authentication implementation sequence after approval
1. Configure an explicitly disposable MongoDB replica set and run the Phase 2.4 PoC; resolve the internal Better Auth transaction-context dependency before production use.
2. Verify Better Auth sessions and the offline Super Admin bootstrap against an isolated database; make no role assignment until the target is positively identified and separately approved.
3. Implement a shared transactional last-Super-Admin guard for all future role/status mutations, and decide whether session-age freshness is sufficient or a password challenge is required.
4. Finalize invitation/audit/security-state schema and required indexes; verify index readiness before any invitation acceptance is enabled.
5. After explicit phase approval, implement invitation create/resend/revoke and after-commit delivery; ensure raw tokens are never persisted or logged.
6. Implement invitation redemption and required email verification, preserving `disableSignUp: true`; establish sessions only after verified email according to the approved flow. (Superseded in part by Phase 2.7 / D-019: `disableSignUp` is relaxed only when the fail-closed gate is configured; direct HTTP sign-up remains blocked.)
7. Add token-aware `/signup`, role-aware route/navigation gates, session/logout handling, and safe failure states. (Token-aware `/signup` implemented in Phase 2.7.)
8. Complete focused role, invitation-race, rollback, verification, session, deactivation, audit, and bootstrap tests before security review. (Focused unit/API tests implemented; live replica-set rollback/concurrency evidence and deactivation/session-revocation flows remain pending. Do not start Phase 2.8 without approval.)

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
- Phase 2.2 role/access and account-management policy (approved; RBAC foundation implemented in Phase 2.5; invitation/account management pending).
- Phase 2.3 compatibility investigation (source review complete; Phase 2.4 real transaction integration blocked; email/session flow remains unverified).
- Contacts/contact groups remain deferred features; Admin management and Operator use-only permissions are approved for their eventual implementation.
- Subscriptions and wallets.
- Multi-tenancy.
- Advanced analytics.

