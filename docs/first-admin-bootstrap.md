# First Platform Admin Bootstrap

Invite and approval flows assume at least one existing `platform_admin`. A new deployed environment needs a first admin bootstrapped once.

The project includes a secret-gated HTTP Function for this:

- `bootstrapPlatformAdmin`

## Required Function Environment Value

```env
BOOTSTRAP_PLATFORM_ADMIN_SECRET=
```

## Example Request

After Functions are deployed:

```bash
curl -X POST "https://us-central1-YOUR_PROJECT_ID.cloudfunctions.net/bootstrapPlatformAdmin" \
  -H "Content-Type: application/json" \
  -H "X-Bootstrap-Secret: YOUR_BOOTSTRAP_PLATFORM_ADMIN_SECRET" \
  -d '{
    "email": "admin@example.com",
    "password": "CHOOSE_A_STRONG_PASSWORD",
    "first_name": "Admin",
    "last_name": "User",
    "ecosystem_id": "YOUR_ECOSYSTEM_ID",
    "organization_id": ""
  }'
```

## Behavior

The bootstrap function:

- Works only when no `platform_admin` exists yet
- Creates the Firebase Auth user if needed
- Creates the `people` record
- Creates an active `person_memberships` record with role `platform_admin`

After this succeeds:

1. Sign in through the deployed app.
2. Verify admin access.
3. Rotate or remove `BOOTSTRAP_PLATFORM_ADMIN_SECRET`.

## Adding a network

A deployment can hold more than one network (a city cluster and a statewide
network, for example). Each is an `ecosystems/{id}` document. Create one with a
stable id that partners can put in their integration config, the same id in
the sandbox and in production:

```bash
FIREBASE_PROJECT_ID=YOUR_PROJECT_ID node scripts/provision-network.mjs \
  --id eco_connecticut --name "NETWORK NAME" --region "Connecticut"            # dry run
FIREBASE_PROJECT_ID=YOUR_PROJECT_ID node scripts/provision-network.mjs \
  --id eco_connecticut --name "NETWORK NAME" --region "Connecticut" --apply    # write
```

The script writes only the network document. A platform admin then switches to
the network in the app and adds partners from **Partners**, so each
organization's admin signs that network's agreements. An organization can
belong to several networks, but its API key is refused until it has signed in
every one of them, so add an already-connected organization to a second
network only when its admin is ready to sign.

### Moving an organization to another network

For an organization that was set up in the wrong network. Do not invite it
again from **Partners**: that creates a second organization. Move the existing
one, with its staff accounts:

```bash
FIREBASE_PROJECT_ID=YOUR_PROJECT_ID node scripts/move-organization-network.mjs \
  --org ORG_ID --from eco_new_haven --to eco_connecticut --end-personal-memberships    # dry run
```

The dry run lists every change; add `--apply` to write them as one commit. The
script stops if the organization has referrals, clients or other records in
the old network, which it does not move. An admin signs the new network's
agreements at next sign-in. To undo a move, run it again with `--from` and
`--to` swapped.
