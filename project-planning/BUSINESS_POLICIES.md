# Business Policies

Status: Planning — awaiting approval  
Last updated: 2026-12-19

## Policy classification
1. **Verified requirement:** directly stated or supported by approved project instructions.
2. **Provider-specific restriction:** documented or reported by the provider for a specific country/provider.
3. **Recommended internal policy:** proposed operational control requiring approval.
4. **Unverified assumption:** not yet confirmed and not safe for production decisions.

## Registration and account policy (master plan, D-021)
- Verified requirement: public self-registration is open; every self-registered account receives the server-assigned default role `user`. Role, activation status, and ownership fields are never accepted from registration or profile input.
- Invitation-only registration, invitation tokens/redemption/recovery, and the legacy `operator`/`viewer` roles are superseded; the legacy invitation system and permission were removed from active code in Phase 1.3 (D-024), while historical records are preserved, not silently rewritten.
- Accounts carry an activation state enforced at sign-in and on every protected request; deactivation revokes sessions. Email verification is required only when a real delivery provider is configured and tested — never claim delivery without one.
- Every user-owned record is scoped to its authenticated owner; Admin operational access (when enabled) and Super Admin management follow the permission matrix in BUSINESS_REQUIREMENTS.md (BR-21…BR-26), enforced server-side.

## Sender ID policy
- Recommended internal policy: maintain a reviewed registry of country/provider/Sender ID combinations.
- Sender ID records require an approval status, effective dates, provider account, source reference, and review date.
- `ALPHANUMERIC` text, numeric Sender ID, and fallback behavior are stored separately; no representation is assumed to be portable.
- Twilio's [published Bangladesh guideline](https://www.twilio.com/en-us/guidelines/bd/sms) says registration is required for Grameenphone, Robi/Axiata, and Teletalk; it reports unregistered IDs blocked since 2025-09-08 and recommends pre-registration for full coverage. Its current page reports a three-week provisioning time. This is provider documentation, not legal advice or evidence that a Sender ID has been registered for this company.
- Twilio reports two-way SMS unsupported in Bangladesh. Alphanumeric Sender IDs are one-way and Twilio STOP keyword handling does not automatically stop these messages; consent and opt-out arrangements must be reviewed before launch.
- Bangladesh stays disabled until the selected provider/account, destination-network route, sender registration/approval, content/use case, and current country rules are verified.

## Country support policy
- Countries are disabled until the platform owner records provider and regulatory evidence.
- Country configuration must identify whether Sender IDs are supported and whether a local number is required.
- Country support is not inferred from a provider's broad regional coverage.

## Pricing and cost policy
- MVP does not contain a customer or wallet billing system.
- Recommended internal policy: record provider and route cost metadata only if the provider supplies reliable values.
- Twilio's [SMS pricing information](https://www.twilio.com/en-us/sms/pricing) is destination-, carrier-, sender-, and segment-dependent; additional carrier fees and price changes may apply. Messages are billed per segment. The public Bangladesh pricing URL tested redirected to the United States pricing page, so no Bangladesh numeric price is asserted here.
- Before enabling Bangladesh or any other destination, obtain current Twilio account/route-specific pricing evidence. Verify outbound per-segment pricing, carrier surcharges, sender registration/provisioning fees, failed-message fees, currency/tax, volume discounts, and account minimums.
- Unverified: current Bangladesh pricing, route-specific carrier charges, and internal cost allocation policies. Recheck Twilio's pricing before launch because prices and carrier fees may change.

## Campaign and bulk policy
- Bulk SMS, scheduling, and contact campaigns are out of the MVP core; they may be added only in a later approved phase after single-SMS sending, delivery tracking, and ownership isolation are proven.
- No API or UI should imply campaign support until that phase exists. (Master-plan supersession note: the earlier absolute exclusion is relaxed to "deferred," per D-021.)

## Consent and opt-out policy
- Applicable consent and opt-out requirements must be reviewed for each enabled jurisdiction and use case; this is not legal advice.
- Twilio's Alphanumeric Sender ID documentation requires recipient opt-in and an opt-out method before sending. In Bangladesh, Twilio reports two-way SMS is unsupported; alphanumeric senders are one-way and its STOP keyword mechanism does not automatically stop such traffic. Establish an effective, monitored opt-out process before enabling this route.
- An automated consent/contact-management subsystem remains outside the initial single-SMS scope unless separately approved. Its absence does not waive applicable consent or opt-out obligations.

## Data retention policy
- Recommended internal policy:
  - Keep message audit records for an approved retention period.
  - Keep delivery receipts sufficient for operations and dispute handling.
  - Minimize recipient data in logs and analytics.
  - Purge or anonymize expired records using documented, authorized jobs.
- Exact retention duration requires approval; no duration is established.

## Admin responsibilities
- Use only approved destinations and Sender IDs.
- Review provider rejections and delivery failures.
- Maintain provider credentials and Sender ID evidence.
- Report suspected abuse, unauthorized access, or data exposure.
- Do not modify audit records or bypass provider controls.
- Admins must not promote/demote users, manage roles/status, access Super Admin APIs, or change their own role; only Super Admins perform user management (promote/demote/activate/deactivate) under audit.
- Normal users must never access another user's data; ownership violations are security incidents, not convenience features.

## Failure handling
- Provider network timeout: internal state remains `PENDING_PROVIDER_CONFIRMATION` unless a provider report or retry proves otherwise.
- Provider rejection: store as final `FAILED` with normalized reason code.
- Duplicate webhook: return success and make no state change.
- Out-of-order receipts: preserve the latest monotonic provider state according to provider rules.
- Unknown provider: reject configuration rather than attempt fallback.

## Future expansion
Bulk messaging and background processing may be added only after explicit MVP approval and a documented requirement. Redis, queues, and workers are not established architecture decisions.

