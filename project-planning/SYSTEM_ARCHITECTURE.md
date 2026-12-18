# System Architecture

Status: Planning — awaiting approval  
Last updated: 2026-12-19

## Architecture summary
The MVP has three layers:

```text
Browser
  -> Next.js App Router admin UI
  -> Express.js API (Vercel Serverless Function)
      -> Better Auth session verification
      -> Native MongoDB repositories
      -> SMS provider adapter
      -> External SMS provider
External SMS provider
  -> Signed delivery-receipt webhook
  -> Express.js API
      -> Webhook validation
      -> Idempotent message update
      -> MongoDB
```

## Frontend architecture
- Next.js App Router with TypeScript.
- Tailwind CSS and shadcn/ui.
- Lucide React.
- Recharts only when reporting implementation is approved.
- Current foundation: Tailwind CSS, Next.js, React, and TypeScript are installed; shadcn/ui, Lucide React, and Recharts are not yet dependencies.
- The current Next.js starter page is an unmodified scaffold and not the SMS admin UI.
- Server rendering/actions must never expose provider credentials or bypass API authorization.
- Frontend calls versioned API endpoints; it does not access MongoDB directly.

## Backend architecture
- Node.js, Express.js, ES Modules, plain JavaScript.
- Minimal modular layers: routes, middleware, controllers, validation, services, repositories, and provider adapters.
- Centralized error handling and consistent JSON responses.
- Direct single-SMS submission in the MVP.
- Provider HTTP calls occur synchronously; no queue or worker is introduced.
- Current foundation: an Express app exports the API and exposes `GET /api/v1/health`; authentication, database connections, services, repositories, and provider adapters are not implemented.
- Future background processing must use the existing message and provider command abstractions without changing the API contract.

## Authentication architecture
- Better Auth with MongoDB adapter and secure server-side sessions.
- Better Auth is installed in a compatible version that provides MongoDB adapter support; the exact package version is selected during implementation.
- MongoDB 4.2 or later is required. [Official MongoDB adapter documentation](https://better-auth.com/docs/adapters/mongo)
- Public registration is disabled.
- Initial authorization rule: only the configured administrator is permitted to send.
- Session cookies use secure, HTTP-only, and same-site settings appropriate for the deployment domain.

## Database architecture
- MongoDB Atlas.
- Native `mongodb` Node.js driver only.
- No Mongoose, Prisma, or ODM.
- MongoDB collections are documented in `DATABASE_DESIGN.md`.
- A MongoDB client is reused across serverless invocations where supported by warm instance reuse.
- No cross-region multi-registry assumption is made.

## SMS provider architecture
### Provider-independent boundary
Country detection, E.164 normalization, eligibility checks, business rules, internal message records, and internal status transitions belong to the SMS domain service. Adapters handle only provider-specific request/response formats, capabilities, and webhook verification/normalization. A provider adapter must not decide whether a Sender ID is approved; it receives a previously approved sender configuration and must reject unsupported combinations.

Proposed adapter contract:

```text
getCapabilities({ countryCode, senderType })
submitMessage({ toE164, sender, text, messagingServiceId?, statusCallbackUrl, correlationId })
verifyWebhook({ url, method, headers, contentType, rawBody, parsedBody })
normalizeWebhook({ headers, parsedBody }) // normalized message ID, status, error, event time
getMessageStatus(providerMessageId) // optional provider capability
```

Platform services depend on a normalized result: provider message ID, accepted/rejected/indeterminate submission, provider status, and optional segment/cost metadata. Webhook events map to internal `DELIVERED`, `FAILED`, or `UNKNOWN` states without leaking provider-specific status names into business logic.

The platform's idempotency key prevents duplicate local submissions. Do not assume a provider honors that key. If a submission times out after it may have reached the provider, record an indeterminate outcome and reconcile it; do not automatically resubmit and risk sending a duplicate.

### Provider selection

Twilio Programmable Messaging API is the approved primary provider for the initial single-SMS integration. Vonage and Infobip are future candidates only; they are not active integrations.

Use a Twilio Messaging Service when its configured sender pool, country matching, sender selection, and status callback setup are appropriate for the destination. Before use, verify that the service cannot select an unapproved sender or an unintended fallback for that country. Where a Messaging Service is not suitable, use an explicitly configured and verified sender through the same adapter. Do not let provider-side sender selection bypass platform country/Sender ID eligibility checks.

The provider choice does not approve any destination, route, use case, or Sender ID. Country enablement requires current provider/account-specific evidence and an approved sender configuration.

| Candidate | Verified capabilities relevant to MVP | Open verification |
|---|---|---|
| Twilio (approved primary) | Programmable Messaging REST API accepts E.164 recipients and a sender or Messaging Service; Messaging Services support sender pools and asynchronous delivery status callbacks. Official `twilio-node` supports Node.js 20, 22, and 24. | Account-specific access, approved use case, Bangladesh route quality, sender registration, exact current costs, throughput, and support response commitments. |
| Vonage (future candidate) | Official SMS API documentation describes outbound messaging and delivery receipts. | No integration approved; country/operator support, sender registration, costs, route quality, and selected API/version require evaluation if proposed later. |
| Infobip (future candidate) | Official documentation describes SMS submission, delivery reports, and sender provisioning. | No integration approved; country/operator support, sender registration, costs, route quality, and account-specific terms require evaluation if proposed later. |

Do not route production messages until account, country, sender, pricing, and compliance verification are documented and the destination is explicitly enabled.

Official documentation reviewed:
- [Twilio Bangladesh SMS guidelines](https://www.twilio.com/en-us/guidelines/bd/sms)
- [Twilio Alphanumeric Sender IDs](https://www.twilio.com/docs/messaging/services/alphanumeric-sender-ids-in-messaging-services)
- [Twilio Messaging Services](https://www.twilio.com/docs/messaging/services)
- [Twilio Messages API](https://www.twilio.com/docs/messaging/api/message-resource)
- [Twilio outbound status callbacks](https://www.twilio.com/docs/messaging/guides/track-outbound-message-status)
- [Twilio webhook security](https://www.twilio.com/docs/usage/api-security-reference-guide/webhook)
- [Official `twilio-node` repository and supported Node.js versions](https://github.com/twilio/twilio-node)
- [Vonage country-specific SMS features](https://developer.vonage.com/en/messaging/sms/guides/country-specific-features) and [delivery receipts](https://developer.vonage.com/en/messaging/sms/guides/delivery-receipts)
- [Infobip sender and number guidance](https://www.infobip.com/docs/sms/get-started/senders-and-numbers) and [SMS delivery report quickstart](https://www.infobip.com/docs/developer-resources/quickstart)

### Twilio-specific findings and Bangladesh caveats
- Twilio's Bangladesh SMS guideline lists country code `+880`, states two-way SMS is unsupported, and says Sender ID registration is required for Grameenphone, Robi/Axiata, and Teletalk. It reports unregistered Sender IDs on those networks blocked from 2025-09-08. Twilio recommends a pre-registered alphanumeric sender for full country coverage; the guideline lists three weeks for international pre-registration. These are Twilio-published requirements, not proof that this project or any company Sender ID is approved.
- Twilio's same guideline says dynamic alphanumeric sender IDs are not supported on those three networks, though supported on the remaining Bangladesh networks; international pre-registration is supported for the named networks. Re-check the live guideline and actual account/route before enabling Bangladesh.
- Twilio documents alphanumeric senders as one-way, paid-account-only, limited to supported destination countries, and generally up to 11 characters. Recipients cannot reply directly; Twilio STOP keyword handling does not automatically stop alphanumeric sender traffic. The business must separately satisfy applicable consent and opt-out requirements.
- The Twilio Message API's initial response is not proof of delivery. Status callbacks are POSTed as `application/x-www-form-urlencoded`, and status changes include `sent`/`failed` and later `delivered`/`undelivered`; no callback is sent for the initial status. Map only verified status evidence into internal state.
- Twilio webhook validation requires the externally visible URL, `X-Twilio-Signature`, and the complete request parameters/body. Use Twilio's SDK validation helper, preserve the original form fields and reconstruct the external URL correctly behind Vercel/proxies. Twilio documents default Auth Token/HMAC-SHA1 and optional dedicated shared-key/HMAC-SHA256 configuration; verify SDK support before enabling the latter.
- The official `twilio-node` project lists Node.js 20, 22, and 24 as supported. Current project Node.js 24 is within that stated range. No SDK package is installed or selected in this evaluation.

### Provider credential boundary
- Credentials are read only by the server-side provider adapter from deployment environment variables; never expose them to the Next.js browser bundle or return/log their values.
- Twilio server-side variables: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and, if API-key authentication is chosen, `TWILIO_API_KEY_SID` and `TWILIO_API_KEY_SECRET`. Keep webhook signing/validation secrets separate when configured. These are names only; no values or credentials are assumed to exist.
- Equivalent provider-specific credentials for Vonage/Infobip remain adapter configuration, not fields in core SMS business logic.

## Webhook architecture
- Dedicated provider webhook routes.
- Preserve request content type and sufficient original data for provider-specific verification. Twilio status callbacks are URL-encoded form POSTs; a JSON-only webhook parser is insufficient.
- Reconstruct the externally visible HTTPS callback URL correctly when the API is behind Vercel or a reverse proxy; validate using the provider's official SDK helper where available.
- Signature or secret verification is mandatory in production.
- Verify provider timestamp and replay protections when the provider exposes them.
- Every webhook has an internal deduplication key or provider message/event key.
- Unknown providers or malformed payloads are rejected with no state mutation.
- Provider callbacks may be duplicated and can arrive out of order; apply idempotent and monotonic status transitions.

## Deployment architecture
- Next.js frontend on Vercel.
- Express API in Vercel Serverless Functions.
- MongoDB Atlas.
- API and frontend domains may share or use separate origins according to CORS configuration.
- Vercel serverless function regions should be close to MongoDB and the SMS provider.
- Vercel supports an Express app deployment/export pattern. [Official Vercel Node.js documentation](https://vercel.com/docs/functions/runtimes/node-js)

## Security boundaries
- Browser cannot access provider credentials or database connection strings.
- API requires authentication for SMS and configuration operations.
- Webhook routes require provider verification and are separate from admin routes.
- Audit events record actor, action, target, result, and timestamp.
- Secrets are environment variables; no credential is committed.

