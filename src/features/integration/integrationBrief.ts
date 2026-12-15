/**
 * The integration brief — everything a partner's developer, or their AI
 * coding assistant, needs to connect the partner's system to the network,
 * with the partner's own identifiers filled in.
 *
 * One source for two places: the in-app integration guide shows it (and
 * offers it to copy or download), and docs/partner-api/INTEGRATION_BRIEF.md
 * is generated from it with placeholders (`npm run docs:integration-brief`;
 * a unit test fails if the committed copy is stale).
 *
 * Pure: no React, no Firebase.
 */

export interface IntegrationBriefInput {
  referralOnly?: boolean;
  orgId: string;
  orgName: string;
  ecosystemId: string;
  ecosystemName: string;
  /** e.g. https://us-central1-PROJECT.cloudfunctions.net */
  functionsBaseUrl: string;
  /** e.g. https://entrepreneurship-nexus.web.app */
  appBaseUrl: string;
}

/**
 * The shared sandbox every partner develops against before touching production.
 * Literal rather than imported so the brief generator can load this file on its
 * own; a test pins it to ENVIRONMENTS.sandbox in functions/src/apiKeys/environment.ts.
 */
export const SANDBOX = {
  functionsBaseUrl: 'https://us-central1-entrepreneurship-nexus-staging.cloudfunctions.net',
  appBaseUrl: 'https://entrepreneurship-nexus-staging.web.app',
  ecosystemId: 'eco_connecticut',
};

export const PLACEHOLDER_INPUT: IntegrationBriefInput = {
  orgId: '<YOUR_ORG_ID>',
  orgName: '<Your Organization>',
  ecosystemId: '<ECOSYSTEM_ID>',
  ecosystemName: '<Network name>',
  functionsBaseUrl: '<FUNCTIONS_BASE_URL>',
  appBaseUrl: '<NEXUS_APP_URL>',
};

export const buildEmbedSnippet = (input: IntegrationBriefInput) =>
  `<div data-nexus-consent
     data-terms-url="${input.functionsBaseUrl}/getConsentTerms"
     data-organization="${input.orgName}"></div>
<script src="${input.appBaseUrl}/embed/nexus-consent.js" defer></script>`;

export const buildIntegrationBrief = (input: IntegrationBriefInput): string => {
  const B = input.functionsBaseUrl;
  if (input.referralOnly) return `# Referral inbox for ${input.orgName} in ${input.ecosystemName}

Referral partner · organization ${input.orgId}. Receive and answer approved introductions.
No directory, enrollment, outgoing referrals or coaching. Never bulk import or market to founders.
Confirm agreements are current and administrator pauses cleared. Keep NEXUS_API_KEY
on your server and send it in X-Nexus-API-Key. Never log keys or referral content.
First use fictional records and separate sandbox settings at ${SANDBOX.functionsBaseUrl}
with a sandbox organization, network ID and key from the operator.

1. Poll GET ${B}/partnerListReferrals?ecosystem_id=${input.ecosystemId}&direction=incoming
   and reconcile the referrals array by referral_id. Pending grants no new email access.
2. After human review POST ${B}/partnerUpdateReferral with JSON
   {"referral_id":"ID","status":"accepted"} or status "rejected".
   Poll again for contact after acceptance. Use only for the requested service.
3. For accepted work send status "completed" with an outcome. Keep response_notes
   suitable for the referring organization. Stop contact on request.
4. Test duplicate polling, rejection, acceptance and completion. On 401 or 403
   check configuration and agreements. On 409 refresh status before retrying.
   Back off on 429. See docs/partner-api/openapi.yaml for the API reference.
`;
  return `# Connecting ${input.orgName} to ${input.ecosystemName}

You are integrating ${input.orgName}'s own system (its CRM, member database, program
signup, or website) with a shared entrepreneurship network. Read this whole brief
before writing code. Use the sections for the workflows you support.

## What the network is

Independent support organizations keep their own systems and records. When they
work with the same entrepreneur, the network lets them coordinate: make and answer
referrals, see that a partner is also helping someone, and report together — without
anyone handing over a database. Verify current agreements and resolve any administrative pauses before going live.

## Rules this integration must follow

These come from the agreements ${input.orgName} signed. Code that breaks them is a
breach of those agreements, not a style issue.

1. **Push only people ${input.orgName} actually works with**, at the moment it starts
   working with them. No bulk imports of whole contact lists, and no backfills of
   people who have not interacted with ${input.orgName}.
2. **Ask the entrepreneur.** When someone signs up for a program, show them the
   network's consent terms (step 3) in the network's exact words, and only send
   \`consent\` if they ticked the agreement. Never pre-tick, never default to yes.
   If you cannot show the terms, the network emails them itself (step 1).
3. **Notes stay private.** Notes you send on activity are stored for
   ${input.orgName} only. Still, do not send sensitive case notes, financials, health,
   immigration or similar information — the network does not need them.
4. **Only refer people who asked or agreed.** \`partnerCreateReferral\` requires
   \`entrepreneur_agreed: true\`; set it only when that is true.
5. **Keep the API key secret.** Store it in a secret manager or environment variable,
   server-side only. Never put it in a browser, a mobile app, a repository, or a log.
6. **Answer referrals.** Referrals to ${input.orgName} must be accepted or declined,
   and completed with an outcome when the work is done.

## Develop against the sandbox first

Do not run your first test against production. The network runs a sandbox: a
separate project with the same API, invented people only, purged periodically.

| | Sandbox | Production |
|---|---|---|
| API base URL | \`${SANDBOX.functionsBaseUrl}\` | \`${B}\` |
| App / consent block host | \`${SANDBOX.appBaseUrl}\` | \`${input.appBaseUrl}\` |
| \`ecosystem_id\` | \`${SANDBOX.ecosystemId}\` | \`${input.ecosystemId}\` |
| \`eso_org_id\` and API key | mint your own: \`POST ${SANDBOX.functionsBaseUrl}/provisionDemoAgency\` with \`{"name": "${input.orgName}", "invite_code": "<from the network administrator>"}\` — returns \`organization.id\` and a key shown once | the values below |

The sandbox and production are separate databases. A key and org id work only in
the environment that issued them — production keys start with \`sk_live_\`, sandbox
keys with \`sk_test_\` or \`nxk_demo_\` — so the four values always move together.
Pairing the sandbox URL with a production key (or the reverse) returns 401 with
\`"reason": "wrong_environment"\`.

Build with the base URL, ecosystem id, org id and key all read from configuration,
so moving to production is a configuration change and nothing else. Prove the
integration on the sandbox with the twelve checks in
\`docs/partner-api/AI_AGENT_ACCEPTANCE_TEST.md\` (in the repository linked at the
end), then switch the four values to production. Use \`example.com\` addresses in
the sandbox. Staging uses Postmark test mode. Never send real people to the sandbox.

## Your identifiers

| | |
|---|---|
| API base URL | \`${B}\` |
| Organization ID (\`eso_org_id\`) | \`${input.orgId}\` |
| Network ID (\`ecosystem_id\`) | \`${input.ecosystemId}\` |
| API key | from the network's API Keys page (an admin of ${input.orgName} creates it). Read it from an environment variable, e.g. \`NEXUS_API_KEY\`. |
| Source name | choose one stable string for your system, e.g. \`${input.orgId.replace(/^org_/, '')}_crm\`. Never change it. |

Every request is HTTPS JSON with the header \`X-Nexus-API-Key: <key>\`.
Responses are \`{ "ok": true, ... }\` or \`{ "error": "...", "reason"?: "..." }\`.

**Your record IDs are the identity anchor.** Everything you push carries
\`external_ref: { "source": SOURCE, "id": "<your record id>" }\`. The same ref always
updates the same record, so every call is safe to retry. Other organizations never
see your IDs, and you never see theirs.

## Step 1 — Send the entrepreneur when you start working with them

\`POST ${B}/partnerUpsertPerson\`

\`\`\`json
{
  "external_ref": { "source": "SOURCE", "id": "12345" },
  "ecosystem_id": "${input.ecosystemId}",
  "eso_org_id": "${input.orgId}",
  "first_name": "Grace",
  "last_name": "Hopper",
  "email": "grace@example.com",
  "consent": {
    "agreed": true,
    "terms_hash": "<from the consent block or getConsentTerms>",
    "directory_listing": false,
    "share_details": false,
    "accepted_at": "2026-09-24T15:04:05Z"
  }
}
\`\`\`

- \`consent\` is optional. Include it only when the entrepreneur ticked the network
  agreement (step 3). Omit it otherwise — the person is still created, and nothing
  beyond the compact's "always shared" tier happens until they choose.
- Response: \`{ "ok": true, "nexus_id": "...", "action": "created" | "updated" | "linked",
  "consent": { "terms_accepted", "directory_listed", "shares_details" } }\`.
  \`linked\` means another partner already works with this person (matched by email):
  that is the network working, not an error. Store \`nexus_id\` if convenient.
- \`consent_terms_outdated: true\` in the response (with \`current_terms_hash\`): the
  terms changed since the entrepreneur agreed. The push itself succeeded and any
  consent already on file stands, but nothing new was recorded — the network asks
  the entrepreneur directly. Show them the current terms next time they are on your
  site and resend; do not resend with a guessed hash.
- If a sync returns \`409 email_change_requires_review\`, ask the network operator
  to verify the address. Keep the same identifier and wait for the correction.
- Without consent the network attempts a notice. \`consent_notice_sent\` reports
  whether a notice was sent on this call. A false value can mean no notice was
  needed, delivery failed or a limit applied. Do not send your own reminder.
  Failed sends can retry on a later sync, once per day for up to three attempts.

To read a person back: \`GET ${B}/partnerGetPerson?source=SOURCE&id=12345&ecosystem_id=${input.ecosystemId}\`
(returns your own refs and their consent state in this network).

## Step 2 — Send program participation

\`POST ${B}/partnerUpsertParticipation\` — after the person exists.

\`\`\`json
{
  "person_external_ref": { "source": "SOURCE", "id": "12345" },
  "participation_external_ref": { "source": "SOURCE", "id": "12345_accelerator_2026" },
  "ecosystem_id": "${input.ecosystemId}",
  "eso_org_id": "${input.orgId}",
  "participation_type": "program",
  "name": "Hardware Accelerator — Spring 2026",
  "status": "active",
  "start_date": "2026-03-01"
}
\`\`\`

- \`participation_type\`: \`program | membership | application | residency | rental | event | service\`.
- \`status\`: \`applied | waitlisted | active | past\`. When it ends, send \`status: "past"\`
  with \`end_date\` — never delete; the history is what partners and the statistics use.
- Always send \`participation_external_ref\` so updates don't create duplicates.
- Partners who work with the same person see that they are in "a program with
  ${input.orgName}" and its status and dates; the program \`name\` only if the
  entrepreneur chose to share details.

## Step 3 — Put the consent terms in your signup form

The entrepreneur must see the network's terms in the network's words.

**If your site already has an opt-in** ("share my profile with partner
organizations", a "join the network" checkbox), it does not count as consent to
the network: the network never learned the person said yes, and the words were
yours, not the network's. Replace its wording with the terms below and record the
\`terms_hash\` shown; keep any local flag you need alongside. This is the mistake the
first pilot partner made — see the worked example at the end.

Pick one of these to show the terms:

**A. The consent block (recommended for web forms).** Paste inside your existing
\`<form>\`:

\`\`\`html
${buildEmbedSnippet(input)}
\`\`\`

It is one checkbox, not an extra page: "Join the network" with a four-line summary in
the network's own words and a link to the full terms (\`terms_url\`), and — once ticked —
the two choices (directory listing pre-ticked, detail sharing off). It adds hidden
fields to your form: \`nexus_consent_agreed\`, \`nexus_consent_terms_hash\`,
\`nexus_consent_directory_listing\`, \`nexus_consent_share_details\`,
\`nexus_consent_accepted_at\`. Your server maps them to the \`consent\` object in step 1,
and sends \`consent\` only when \`nexus_consent_agreed == "true"\` (omit \`accepted_at\`
if the field is empty). The block never blocks your own signup: joining the network is
optional for the entrepreneur.

Options on the element: \`data-default-agreed="true"\` pre-ticks joining (the timestamp
is then taken when the form is submitted; use this only where the surrounding form
makes the choice obvious — an unticked box is stronger evidence of consent);
\`data-layout="full"\` shows the full terms inline and all choices up front;
\`data-field-prefix\` renames the hidden fields.

Preview what entrepreneurs see: ${input.appBaseUrl}/consent?demo=1

**B. Render the terms yourself** (server-rendered forms, native apps): \`GET ${B}/getConsentTerms\`
returns \`summary\` (heading, intro, always, choice, never), \`choices\` (labels, help
text and defaults for \`agree\`, \`directory_listing\`, \`share_details\` — respect the
defaults: directory on, details off), \`terms_url\` (link to the full text), the full
\`documents\` and \`terms_hash\`. Show the summary and choice labels verbatim, link or
show the full documents, and send back \`terms_hash\` with the answers. Cache the response
for a few minutes, not permanently: a stale hash records nothing (the push still
succeeds, with \`consent_terms_outdated: true\`).
If the terms cannot be fetched, do not offer joining — nobody can agree to terms
they have not seen.

**Referral partners** (organizations invited to receive referrals rather than as
members) do not use this step: \`partnerUpsertPerson\` and the other push endpoints
return \`403 referral_partner_tier\`. Their integration is steps 4–6: receive
referrals, answer them, log activity.

**No system of your own yet?** Staff can add clients directly in Nexus (People →
Add person). The network sends them the consent notice itself, the record is your
organization's to work with, and you can connect a system later without re-entering
anyone.

**C. Send them to the network's page.** \`POST ${B}/partnerCreateConsentLink\` with
\`{ "ecosystem_id", "external_ref": { "source", "id" }, "return_url"? }\` returns a
one-time \`consent_url\`. Redirect the entrepreneur there; they come back to
\`return_url\` (https, on your own website) with \`?nexus_consent=accepted|declined\`.

**Whichever you pick, store the answers on the person's account** — \`terms_hash\`,
the two choices, and when they agreed — and attach them as \`consent\` on **every**
push for that person, not only the first. A push triggered later from your CRM
(a tag applied, a status change) must carry the same consent, or the network will
treat it as a person who has not been asked. That means you need the mapping from
your CRM record to the account the person signs in with; find it before writing
the consent code.

## Step 4 — Referrals

**Choose a destination** with a signed member key.
\`GET ${B}/partnerListDestinations?ecosystem_id=${input.ecosystemId}\`
returns \`destinations\` with id, name, tier, requires_founder_approval and support_offerings.
Add \`&service=funding\` for an exact service match. An empty service list means
the services are unconfirmed. Verify the match with the partner.
Keep raw case notes out of referrals. For optional one-way coaching summaries,
use GET ${B}/coachingWorkspace?organization_id=${input.orgId}&ecosystem_id=${input.ecosystemId}&after=0
with a separate bearer key from Coaching → CRM & export. Follow connectors/coaching/README.md
for matching, preview and checkpoints. This feed cannot write sessions back to Nexus.

**Send a referral** when an entrepreneur you work with asks to be introduced:

\`POST ${B}/partnerCreateReferral\`

\`\`\`json
{
  "ecosystem_id": "${input.ecosystemId}",
  "person_external_ref": { "source": "SOURCE", "id": "12345" },
  "receiving_org_id": "<partner org id>",
  "notes": "Grace is building a marine sensor and needs help with patents.",
  "entrepreneur_agreed": true,
  "referral_external_ref": { "source": "SOURCE", "id": "ref-889" }
}
\`\`\`

Write the note for the entrepreneur and receiving partner. Leave contact details out.
For any recipient requiring founder approval, a successful submission can return
\`awaiting_founder\`. The founder has seven days to approve. Until approval there
is no partner referral or webhook. Keep the original external reference on retries.
Do not resubmit a declined or expired request.
**Track one outgoing introduction** with
\`GET ${B}/partnerListReferrals?ecosystem_id=${input.ecosystemId}&direction=outgoing&referral_id=ID\`.
Use the returned referral_id, status and outcome in the referrals array to update
the same local activity. This works before approval and after decline or expiry.

**Receive referrals** either by webhook (step 6) or by polling:
\`GET ${B}/partnerListReferrals?ecosystem_id=${input.ecosystemId}&direction=incoming&status=pending\`.
Each includes the entrepreneur's name and, if you already know them, \`your_external_ref\`.
Acceptance releases the named person's email for this introduction. Never add
people to campaigns or pass on their contact details. Stop on request. A pending
or declined referral grants no new contact access.

**Answer them:** \`POST ${B}/partnerUpdateReferral\` with
\`{ "referral_id", "status": "accepted" | "rejected" | "completed", "response_notes"?, "outcome"? }\`.
Lifecycle: \`pending → accepted | rejected\`, \`accepted → completed\`. A \`409\` with
\`reason: "invalid_transition"\` means the referral is already past that step.
Staff can also answer referrals from the email the network sends, without logging in.

## Step 5 — Activity (optional, recommended)

When staff meet with an entrepreneur, record the fact so partners can coordinate:

\`POST ${B}/partnerLogActivity\`

\`\`\`json
{
  "ecosystem_id": "${input.ecosystemId}",
  "person_external_ref": { "source": "SOURCE", "id": "12345" },
  "activity_external_ref": { "source": "SOURCE", "id": "meeting-5521" },
  "type": "meeting",
  "date": "2026-09-24",
  "share_fact": true,
  "notes": "Optional — stored for ${input.orgName} only."
}
\`\`\`

With \`share_fact: true\`, partners who also work with this entrepreneur see
"${input.orgName} — meeting — 2026-09-24". Nothing else. Set it to \`false\` for
anything you would rather not signal at all.

## Step 6 — Webhooks (optional)

\`POST ${B}/partnerRegisterWebhook\` with \`{ "url": "https://...", "events": ["referral.received", "referral.updated"] }\`
returns a \`signing_secret\` once — store it. Each delivery carries
\`X-Nexus-Signature: sha256=<hex>\`, the HMAC-SHA256 of the raw body with that secret;
verify it with a constant-time comparison before trusting the payload. Payloads carry
IDs, types, dates and statuses — never notes.

## Errors and retries

| Status | Meaning | What to do |
|---|---|---|
| 400 | Bad payload | Log it and fix the mapping. Do not retry unchanged. |
| 401 | Missing, invalid or revoked key, or a key sent to the other environment (the body's \`reason\` and \`hint\` say which) | Stop and alert a human. Do not retry. |
| 403 | Wrong network or organization | Check \`ecosystem_id\` and \`eso_org_id\`. |
| 404 | Unknown person reference | Push the person (step 1) first, then retry. |
| 409 | Terms outdated / invalid referral step | See the step above; do not blindly retry. |
| 429 | Rate limited | Back off and retry later. |
| 5xx / network | Transient | Retry with exponential backoff (1s → 60s), same payload. |

All upserts are idempotent, so retrying the same payload is always safe.

## Before you call it done

- [ ] The API key is read from a secret, server-side only, and never logged.
- [ ] A new program signup creates or updates the person (step 1) with the same
      \`external_ref\` every time.
- [ ] The consent block (or your own rendering of the terms) appears in the signup
      form; \`consent\` is sent only when the agreement box was ticked.
- [ ] Program status changes update participation, ending with \`status: "past"\`.
- [ ] Incoming referrals reach a person at ${input.orgName} who answers them.
- [ ] Errors follow the table above; 401s alert a human.
- [ ] The twelve sandbox checks pass (\`AI_AGENT_ACCEPTANCE_TEST.md\`), and the only
      difference between sandbox and production in your code is configuration.
- [ ] After switching to production: push one real person your organization works
      with, read them back with \`partnerGetPerson\`, and confirm they appear on the
      network's People page for your organization.

Full API reference: \`docs/partner-api/openapi.yaml\` in
https://github.com/jrlogan/Entrepreneurship-Nexus. A worked example — the first
pilot partner's open-source Drupal/CiviCRM integration, and the three things it
got wrong before it got them right — is \`docs/partner-api/EXAMPLE_MAKEHAVEN.md\`
in the same repository. Questions go to the network administrator.
`;
};
