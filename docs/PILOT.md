# The partner pilot

See [Production pilot operations](PILOT-OPERATIONS.md) for emergency controls, monitoring and recovery.

See [Partner outreach](OUTREACH.md) for permissions, sending limits and how to respond to complaints.

Start with **Use Nexus**. Staff can handle introductions in a browser. A CRM
connection is optional. See the [partner handbook](partner-api/README.md).

## Running the pilot

**Operator (network administrator)**

1. Create the network (ecosystem) and your operator account — see
   [first-admin-bootstrap.md](first-admin-bootstrap.md).
2. Check existing organizations and invitations first. Ask an existing admin
   to sign in. For an existing organization without an admin, invite its
   authorized representative through **User Management**. Use **Partners**
   for a new organization. Confirm its network and tier before sending.
3. Watch **Partners** for signatures. For a first introduction, wait until
   both organizations are current and a founder has requested the connection.

**Each partner's admin**

1. Sign in with the invited work account and check the organization and network.
2. Open **Setup & guides**. Members sign three agreements. Referral partners
   sign the referral terms and the data usage agreement.
3. New Haven starts with **Use Nexus** unless this browser already has a
   saved choice. Check your services and intake contact. Assign one staff
   member to check **Referrals** and record outcomes.
4. Members can send an introduction with permission. Referral partners receive
   it only after founder approval. An empty inbox is normal before then.
   Use fictional records in the sandbox for practice.

**Optional CRM integration**

Open **Connect Your System** for a tier-specific brief. Refer developers to
the [integration guide](partner-api/README.md#connecting-your-crm) and the
[MakeHaven example](partner-api/EXAMPLE_MAKEHAVEN.md).

## Testing without emailing real people

The shared staging project uses Postmark validation only. The Functions
override any live token or redirect for this project. Postmark receives
a synthetic destination and checks the message without delivering it.
Use synthetic records because the template body still goes to Postmark.

A successful check is marked `validated`. The invitation link is available
in the app. A founder can use the Trust Center to review an introduction.
The API keeps `consent_notice_sent` false and no delivery timestamp is set.
See `docs/postmark-integration.md` for the test command.

## Where to see it

- **Referrals** — the inbox of referrals to and from your organization.
- **People / Organizations** — the entrepreneurs and ventures you work with,
  plus anyone listed in the directory, with the facts of partners' activity.
- **Reports → Network statistics** — what the partners achieve together.
- `/consent?demo=1` — what entrepreneurs see on the consent page.
- The demo build (`npm run build:demo`) runs everything on sample data with the
  same privacy policy as production.

## What was set aside

`main` was trimmed on 2026-09-24. Everything removed is on the
`archive/full-prototype` branch (tag `v0-full-prototype`), intact and
runnable:

| Module | Why it is out of the MVP |
|---|---|
| Community calendar | An adjacent product; not part of the compact |
| Grant Lab (discovery, drafting) | Adjacent product; depended on Gemini |
| Tasks & AI advisor | Demo-only (localStorage), depended on Gemini |
| Venture Scout | Stub |
| Initiatives & pipelines | Venture progress tracking; participation covers what partners share |
| Metrics manager & economic-impact reports | Ran on mock data; replaced by real network statistics |
| AI profile generation, voice dictation | Gemini dependency with no pilot need |

To bring one back, open a pull request that ports it from the archive branch
as its own module, and have the group agree it belongs:

```bash
git checkout -b feature/<module> main
git checkout archive/full-prototype -- src/features/<module>   # then wire it in
```

Anything that reads other organizations' data must go through the network
view (`src/data/networkView.ts`) and the privacy policy — see
[PRIVACY_MODEL.md](PRIVACY_MODEL.md).
