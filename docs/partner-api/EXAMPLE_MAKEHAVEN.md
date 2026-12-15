# Worked example: MakeHaven (Drupal + CiviCRM)

MakeHaven was the first partner to connect, and its integration is open
source. Read this as a pattern, not a prescription: your stack will differ,
but the shape of a correct integration is the same. Hand this file to your
AI coding assistant alongside the integration brief.

- Bridge module (the API client, push queue, webhook receiver):
  https://github.com/makehaven/entrepreneur_nexus_bridge
- The member opt-in page (where consent is collected):
  https://github.com/makehaven/makerspace_entrepreneur_dashboard —
  `src/Form/EcosystemPreferencesForm.php`

## The shape of it

```
member ticks the network terms ──► stored on their account (terms_hash + choices)
        │                                            │
        └──► push queued ───────► queue worker ──────┴──► partnerUpsertPerson { consent }
                                       ▲
staff applies a CiviCRM tag ───────────┘   (same worker, same consent lookup)

Nexus referral.received webhook ──► queue ──► CiviCRM activity on the contact
```

Three decisions made this work, and each one came from getting it wrong first.

### 1. An opt-in checkbox on your site is not consent to the network

MakeHaven already had an "Connect my account to the regional network"
checkbox. It saved a flag on the member's account and nothing else: the
network never learned the member had said yes, and the push was triggered
separately by staff. So the network, correctly, emailed every pushed member
the consent notice — asking people who had already ticked a box.

The fix: the page now fetches the network's terms (`getConsentTerms`) and
shows the summary, the full documents and the two choices in the network's
own words, then stores the member's answers **with the `terms_hash`** they
were shown. If your site has an existing opt-in, do the same — replace its
wording with the network's, and record the hash. A checkbox that says
"share my profile with partners" in your own words does not count.

### 2. Attach consent to every push, not just the first

Pushes at MakeHaven come from two places: the member saving the opt-in page,
and staff applying a CiviCRM tag. Both go through one queue worker, and the
worker looks up the member's stored consent at push time
(`NexusConsentStore::payloadForContact`). That way a staff-triggered push a
month later still carries consent, and an update after the member changes
their choices carries the new answers. Don't attach consent only in the
signup handler.

This needs a mapping from your CRM record to the account the member logged
in with. MakeHaven's is CiviCRM's `civicrm_uf_match` (contact ↔ Drupal user).
Find yours before you write the consent code.

### 3. If the terms can't be loaded, don't offer joining

`getConsentTerms` is fetched live and cached for five minutes. When the
network is unreachable the page shows "joining is not available right now"
instead of the checkboxes. Nobody can agree to terms they have not seen, and
a hardcoded copy of the terms would go stale — the network records no consent
against an old hash (the push succeeds with `consent_terms_outdated: true`
and the entrepreneur is asked directly), so a stale copy would quietly turn
every signup into an email the entrepreneur has to answer.

## Smaller things worth copying

- **Server-rendered forms can skip the embed block.** MakeHaven renders the
  terms inside a Drupal form so the answers are ordinary form values with
  the site's own validation. The JavaScript block is for plain HTML forms.
- **Log what the network says back.** The worker logs `consent` and
  `consent_notice_sent` from each response. When someone asks "did they get
  the email?" the log answers it.
- **Withdrawal is one-sided.** The partner API has no call to retract a
  member's consent; members change their choices in their Nexus profile. When
  a member un-ticks the box on MakeHaven's page, the site stops attaching
  consent and points them to those settings.
- **Test against staging, from a dev copy of your site.** MakeHaven's local
  site is pointed at the staging network to check the page before anything
  goes live. Production points at the production network; the page must
  degrade correctly (decision 3) when the two are out of step.
- **Pushes come from real activity.** A tag applied, a program joined, a
  member saving the page. There is no bulk import anywhere in the bridge.

## Member businesses: push the founder, then the venture

A member's business is a CiviCRM organization contact. The bridge pushes the
founder first (`partnerUpsertPerson`, `external_ref: { source:
"makehaven_civicrm", id: <individual contact id> }`) and then the business:

```json
POST /partnerUpsertOrganization
{
  "external_ref": { "source": "makehaven_civicrm", "id": "<organization contact id>" },
  "ecosystem_id": "...", "eso_org_id": "...",
  "name": "Acme Woodworks",
  "url": "https://acmewoodworks.com",
  "logo_url": "https://acmewoodworks.com/logo.png",
  "industry_tags": ["Woodworking"],
  "stage": "early revenue",
  "founder_ref": { "id": "<individual contact id>" }
}
```

Without `founder_ref` the venture exists but is listed nowhere: the directory
shows a venture only through a founder who chose to be listed. If the
response says `founder_link_reason: "founder_not_found"`, the person push has
not landed yet — re-push the business after it does.

**Signing in with MakeHaven must find the same records.** MakeHaven's userinfo
sends `civi_contact_id` and `ventures[].id` as CiviCRM contact ids, and its
OIDC provider maps both to `makehaven_civicrm` (`ref_sources`). Mapped keys
are MakeHaven's own partner IDs, so the sign-in resolves them through
MakeHaven's scoped refs and finds the person and venture the bridge pushed,
instead of creating a duplicate venture. Setup: [PENDING_OPS.md](PENDING_OPS.md).

## What MakeHaven has not done yet

Two calls the brief describes that the bridge does not make: membership
status as `partnerUpsertParticipation`, and coaching sessions as
`partnerLogActivity`. Partners see that MakeHaven works with a member, but
not "member since March" or "met last week". Both are additive.

## Coaching in Nexus

Coaches can now work directly in Nexus. Keep detailed notes in the restricted
case. Record commitments and goals there. Use the separate introduction form
for referrals. A CRM release is a distinct decision and never authorizes an
introduction or campaign.

The [coaching connector](../../connectors/coaching/README.md) reads only the
sessions a coach explicitly releases. It uses a separate agency key. Configure
the CiviCRM API4 equivalent of the existing bridge's Nexus ID field, or supply
a verified case-to-contact map. Keep the dedicated coaching activity type out
of the bridge's outbound activity triggers. Use the administrator archive to
move complete coaching files, including private notes, to restricted storage.

## Optional referral work in the Drupal bridge

The bridge source reviewed for this pilot has consent storage, a push queue
and inbound referral events. Its NexusApiClient still needs destination
lookup, referral submission and outgoing status reads. NexusInboundWorker
currently creates a new completed Meeting for each referral event. That
records receipt of a message, not completion of a referral. Use a dedicated
referral activity keyed by the Nexus ID. Queue unresolved contacts for review
and reconcile updates against the API so duplicates or events arriving out
of order cannot reopen a closed case. These changes belong in the bridge
and are separate from the Nexus release.

1. Authenticate the coach and check their assignment to the founder locally.
   Keep the private session in Nexus. A session save never
   triggers a referral. Exclude private notes, files, assessments and contact
   lists from outbound payloads and logs.
2. Request `GET /partnerListDestinations?ecosystem_id=eco_new_haven`.
   The signed member's own organization is omitted. Show name, tier,
   `requires_founder_approval` and `support_offerings`. An empty array means
   services are unconfirmed. Add `&service=funding` for an exact match.
   Recheck the destination before sending. Categories describe services and
   do not establish eligibility, capacity or available appointments.
3. Record consent to the specific introduction separately from any directory
   or data sharing choice. Show the founder the destination and a short
   shareable request. Follow the person consent workflow above and use the
   same person external ID. Send only the agreed request in the required
   `notes` field of `POST /partnerCreateReferral`. Do not also BCC Nexus.
4. Serialize sends by a unique CiviCRM referral activity ID. Keep it in
   `referral_external_ref` for retries. Store the returned `referral_id`.
   Check `GET /partnerListReferrals?ecosystem_id=eco_new_haven&direction=outgoing&referral_id=ID`.
   This returns a single row in `referrals` with ID, status and outcome.
   Stop on declined, expired, rejected or completed. A pending referral is
   awaiting the receiving partner. An awaiting_founder request has not
   reached the partner. Never treat a missing record as approval.
5. Update the same local activity and assign follow-up to the coach.
   Track incoming referrals separately using the existing received webhook.
   Test approval, refusal, duplicate retries, withdrawn access and closure
   with synthetic records before connecting real coaching sessions.
