# Postmark Integration

This project supports Postmark inbound email ingestion without storing secrets in committed code.

## What To Configure In Postmark

Use the Default Inbound Stream or a dedicated inbound stream for introduction/referral mail.

Webhook target:

```text
https://YOUR_FUNCTION_HOST/postmarkInboundWebhook?secret=YOUR_POSTMARK_INBOUND_WEBHOOK_SECRET
```

For local emulator testing:

```text
http://127.0.0.1:55001/entrepreneurship-nexus-local/us-central1/postmarkInboundWebhook?secret=YOUR_POSTMARK_INBOUND_WEBHOOK_SECRET
```

Recommended inbound recipient:

```text
newhaven+introduction@inbound.example.org
```

Recommended staging inbound recipient:

```text
mail-test+introduction@inbound.entrepreneurship.nexus
```

## Secrets

Do not commit these values.

Local emulator secrets should go in:

- `functions/.env.local` or `functions/.env`

Frontend-only helper values can live in root `.env` for local test scripts.

Recommended function env vars:

```text
POSTMARK_INBOUND_WEBHOOK_SECRET=
POSTMARK_INBOUND_ALLOWED_RECIPIENTS=newhaven+introduction@inbound.example.org
POSTMARK_SERVER_TOKEN=
POSTMARK_FROM_EMAIL=
POSTMARK_MESSAGE_STREAM=outbound
```

## Current Implementation

The inbound endpoint is:

- `postmarkInboundWebhook`

It:

1. validates the shared secret from the webhook URL or `x-postmark-webhook-secret`
2. optionally enforces an allowlist of inbound recipient addresses
3. maps the Postmark payload into the existing internal inbound format
4. passes the normalized email into the same intake path used by local/manual testing

## Local Test

With the emulators running and reference data seeded:

```bash
npm run simulate:postmark-inbound
```

If you want to override the secret for local testing:

```bash
POSTMARK_INBOUND_WEBHOOK_SECRET=local-postmark-secret npm run simulate:postmark-inbound
```

## Outbound validation on staging

The project `entrepreneurship-nexus-staging` always uses `POSTMARK_API_TEST`
and a synthetic destination. No server secret or real mailbox is needed.
A live server token or safe-mode redirect cannot enable delivery there.
Only use synthetic data. Message bodies and links are submitted to Postmark.
This setting covers the Postmark transport, including approval requests,
consent, invites and queued notices. Firebase Auth manages its own mail.

From the project root, exercise the actual approval and privacy notice templates
against Postmark with synthetic records in the local emulators.

```bash
npm run build:functions
POSTMARK_SERVER_TOKEN=POSTMARK_API_TEST POSTMARK_FROM_EMAIL=notify@entrepreneurship.nexus \
  npx firebase emulators:exec --project entrepreneurship-nexus-local --only auth,functions,firestore \
  'node scripts/test-postmark-validation.cjs'
```

A validated request stays private until the founder decides. No delivery,
inbox placement, bounce handling or inbound routing is verified by this test.
Never forward a real production email into the shared sandbox.

## Staging inbound test

Use a separate Postmark inbound stream and a separate Firebase project for staging. Do not point test inbound mail at production while tuning parsing behavior.

Seed the staging route and organizations:

```bash
FIREBASE_PROJECT_ID=entrepreneurship-nexus-staging npm run staging:seed-mail-test
```

That seed now also creates ecosystem-scoped records in `authorized_sender_domains`, which are used to:

- map approved staff domains to an ESO organization
- infer the likely referring organization from the sender email domain
- queue sender follow-up notices only for approved ESO domains
- keep generic external senders from receiving internal management links

Supported domain policies are:

- `approved`: domain-affiliated staff can be recognized automatically
- `invite_only`: people on that domain should be invited individually
- `request_access`: senders should use the existing access-request path
- `blocked`: do not send a management follow-up

Then simulate a staging webhook against deployed Functions:

```bash
FIREBASE_PROJECT_ID=entrepreneurship-nexus-staging \
FIREBASE_FUNCTIONS_BASE_URL=https://us-central1-entrepreneurship-nexus-staging.cloudfunctions.net \
POSTMARK_INBOUND_WEBHOOK_SECRET=YOUR_STAGING_SECRET \
NEXUS_MAIL_TEST_ROUTE_ADDRESS=mail-test+introduction@inbound.entrepreneurship.nexus \
npm run simulate:postmark-inbound
```

When you want to clear generated test artifacts but keep the route and seeded orgs:

```bash
FIREBASE_PROJECT_ID=entrepreneurship-nexus-staging npm run staging:cleanup-mail-test
```

## Notes

- The scaffold now handles inbound webhooks and outbound queued notices.
- Outbound sending uses the `sendQueuedNotices` function and reads `POSTMARK_SERVER_TOKEN`, `POSTMARK_FROM_EMAIL`, and `POSTMARK_MESSAGE_STREAM` from env.
- No Postmark secret or token is stored in repo code or committed config.
