# The privacy model, and where it is enforced

This is the model presented to the consortium ("The Federated Compact" deck),
and what the code does to keep it. Partners agree to it when they sign the
network agreements; entrepreneurs agree to it on the consent terms.

## The model

| | What | Who sees it |
|---|---|---|
| **Always shared** | Name; each organization's own records with the entrepreneur; the *fact* of each other's activity — which partner, what kind (meeting, program, referral), when, status | Staff at organizations that actually work with the entrepreneur |
| | Email — own submitted contacts or the named founder on an accepted or completed introduction. Activity logs, participation and outgoing referrals do not unlock email. See [outreach controls](OUTREACH.md). | The submitting or accepting partner |
| **The entrepreneur's choice** | Listing in the network directory (name and venture only) — **on by default** when they consent, so the network builds a list of people to connect | Partners who do *not* already work with them |
| | Details of another organization's records — program names, descriptions, referral outcomes — **off by default** | Partners who work with them, if the entrepreneur shares with all of them or with that partner |
| | That work happened in another of their networks (who, what kind, when, which network) — **off by default**, and only between networks where they turned it on in both. See [Work across networks](#work-across-networks) | Partners who work with them in a connected network |
| **Never shared** | Interaction notes; referral notes outside the two parties; each organization's internal record IDs (`external_refs`). Financial information is not collected at all | Only the organization that wrote them |

## Two ways to take part

| Tier | Signs | Sees | Can |
|---|---|---|---|
| **Member** (`membership_tier: member`, the default) | Network Membership, Network Compact, Data Usage Agreement | Its own records; name + fact of partners' activity for the entrepreneurs it works with; the directory; details with consent | Push people/ventures/participation, refer, receive referrals, connect a system |
| **Referral partner** (`membership_tier: referral_partner`) | Referral Partner Terms, Data Usage Agreement | Only the people referred to it, once it accepts (the referral itself before that); the list of support organizations. No directory, no fact of anyone else's activity, nothing it "pushed" or claimed | Receive and answer referrals, log its own activity, register webhooks. `partnerUpsert*` return 403 `referral_partner_tier` |

Nonprofits are service providers too; the tier is named for what the
organization gets from the network. Operators choose the tier when inviting
(Partners → "How they take part"); the policy reads it as `Viewer.orgTier`
(`computeWorksWith(…, { referralsOnly: true })`), founders see it on "Who is
in the network" (`_membership_tier`), and signature checks use
`requiredAgreementsFor(tier)` everywhere.

**When the terms change.** A new version is not a re-prompt for founders:
their acceptance and choices stand, partners' stored answers keep working
(`consent_terms_outdated` in the API response), and the founder sees a note in
their network settings with a link to `/network-terms` and a one-click
"I've read them" (recorded as a fresh acceptance, `accepted_via: terms_update`).
Organizations must sign every new version before it applies to them (a stale
signature blocks the network view and API key, as a missing one does). For a
change significant enough that the old agreement should not be relied on, set
`RECONSENT_REQUIRED_FOR_ACCEPTANCES_BEFORE` in `functions/src/consent/terms.ts`:
acceptances before that moment stop counting — founders are asked again at
sign-in, and a partner's next push triggers the consent notice.

Consent choices are **per network** and **revocable**; the directory default
is on and detail sharing off, and both are recorded only when the founder is
actually asked (a person pushed without consent is listed nowhere).
A founder can also **leave a network** (their privacy settings → *Leave this
network*): nothing about them then crosses between organizations there — not
even the fact of activity — and they are not listed; each organization they
work with keeps its own records and keeps working with them. Partner pushes
still work (they are the agency's own records) but trigger no notice. Agreeing
to the terms again rejoins.
An organization "works with" an entrepreneur when it has itself recorded
something about them: a participation it provides, a referral it sent or
received (a declined referral does not count for the receiver), an activity it
logged, a record it pushed through the API, or a venture it manages. Working
with a venture counts as working with its founders, and vice versa.

When the organizations a founder came through belong to several networks, the
founder chooses which to be in at first sign-in (`functions/src/networkChoice.ts`).
Every network starts ticked, nothing is joined until they agree, and a network they
untick is recorded as left. They can reopen the choice from their network choices.

Partners store a founder's answers and re-send them on every sync. Answers older than
the founder's own latest choice in Nexus are ignored (`supersededByFounder`), so a
sync cannot put back someone who left or re-list someone who opted out.

### Work across networks

Every activity, participation and referral is logged once and filed under one
network. Two things show elsewhere (`crossNetworkRecords` in the policy):

- **An organization's own activity and participation**, in every network it
  belongs to, when the person or venture is in that network too. No choice is
  needed: nothing is disclosed to anyone else.
- **The fact of other partners' work**, when the founder turned on *Connect
  this network with my other networks* in both networks
  (`network_profiles.cross_network_ecosystems`), has left neither, and the
  organization that did the work has signed in both. Only the fact crosses:
  never notes, never program names, even where details are open. The
  per-activity "let partners know" choice still applies. Between connected
  networks, working with the founder in one counts as working with them in the
  other; it does not unlock their email.

Records keep the network they were filed under, and the app labels them with
it. Referrals do not cross, because a referral names a second organization
that may not be in the other network. Statistics count each record only in its
own network. Leaving a network disconnects it.

Operators (ecosystem managers, platform admins) see the facts across the
network, to run it and produce statistics — never details or notes.

An organization that has **not signed** the network agreements sees only its
own records and gets no API key.

Entrepreneurs see everything about themselves except staff notes. Whether
founders should see notes written about them is an open question for the
consortium (it is on the deck's discussion list).

## Where it is enforced

| Layer | File | What it does |
|---|---|---|
| The policy | `functions/src/privacy/policy.ts` | One pure function, `buildNetworkView(viewer, data)`, decides what each viewer sees and at which tier (`full` / `detail` / `fact`). Tested in `policy.test.ts`. |
| The read path | `functions/src/privacy/networkView.ts` (`getNetworkView`) | Loads a network with the Admin SDK, resolves the viewer from server-side records (role, organization, whether it signed), and returns only the policy's output. |
| The rules | `firestore.rules` | Interactions, referrals and participations are readable directly only by the organization that owns them; ventures only by their people and managing ESOs; directory profiles and consent records only by their parties. Nobody — operators included — can read another organization's notes with the raw SDK. Tested in `src/test/firestore.rules.test.ts`. |
| The app | `src/data/networkView.ts` | Every repo's cross-organization read goes through the network view. The demo applies the *same* policy function to sample data. |
| Partner API | `functions/src/partnerApi.ts` | Partners resolve only their own record IDs (lookups fail closed); webhook payloads never carry notes (`payloadRedaction.ts`); referrals require `entrepreneur_agreed`. |
| Statistics | `functions/src/metrics/networkStats.ts` | Computed over everything, but only counts leave. A publication view hides counts under five. |

## Consent, end to end

- **Terms**: `functions/src/consent/terms.ts` builds the summary, choices and
  full documents from the canonical agreement text
  (`functions/src/agreements/content.ts`) with a `terms_hash`. Consent is
  always recorded against a hash, so it is clear which words were accepted.
- **Collected** in a partner's own signup form (the embeddable block
  `public/embed/nexus-consent.js`, or `getConsentTerms`), on the hosted page
  (`/consent?token=`, from `partnerCreateConsentLink` or the consent email), or
  in the founder's own privacy settings in the app.
- **Recorded** by `functions/src/consent/recordConsent.ts`: agreement
  acceptances with version and hash, the directory and detail-sharing choices
  on `network_profiles/{personId}`, and an audit trail.
- **Consent notices.** A partner adding someone without consent triggers a
  network notice naming that partner. After a successful send or a founder
  response, later syncs from the same partner do not send another notice.
  Failed sends can retry on later syncs within the [outreach limits](OUTREACH.md).
- A GET never records consent (email scanners follow links). Signing in with a
  partner's account (SSO) is not consent.

## Known limits

- Support organizations' own documents (ESOs, funders) are readable by any
  member, including any record IDs other partners attached to them. They
  describe organizations, not entrepreneurs.
- Referrals that arrive by email (BCC intake) are reviewed in Inbound Intake,
  so the operators doing that review see those emails, including the
  introduction text.
- The network view loads a whole network per request. Fine for a pilot of a
  handful of partners; it will need pagination or precomputed views at scale.
- Founders pushed by a partner, who later create their own account, may be
  asked to accept the terms again at first sign-in.
