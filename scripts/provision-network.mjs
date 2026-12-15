/**
 * Create a network (an `ecosystems/{id}` document) in a deployed project.
 *
 * A network is the tenancy boundary: organizations list it in
 * `ecosystem_ids`, people hold memberships in it, and partners sign the
 * agreements once per network. The admin screen can create one too, but it
 * generates a timestamped id. Partners put the network id in their
 * integration config, so a network they connect to should have a stable,
 * readable id that is the same in the sandbox and in production — which is
 * what this script is for.
 *
 * It writes the network document and nothing else. It never changes an
 * organization, a person or a membership: partners join through the app
 * (Partners → add a partner, which invites their admin to sign that network's
 * agreements). Adding a network to an organization that already has an API
 * key blocks that key until its admin signs there (see pilotAccess.ts), so
 * that step is deliberately not automated here.
 *
 * Dry run by default; pass --apply to write. An existing network is left
 * exactly as it is — rename or reconfigure it in Ecosystem Config.
 *
 * Usage:
 *   FIREBASE_PROJECT_ID=entrepreneurship-nexus-staging node scripts/provision-network.mjs \
 *     --id eco_connecticut --name "Connecticut Entrepreneur Network" --region "Connecticut"
 *
 *   # the same, writing:
 *   FIREBASE_PROJECT_ID=... node scripts/provision-network.mjs --id ... --name ... --region ... --apply
 *
 * Auth: `gcloud auth print-access-token`, or set FIRESTORE_ACCESS_TOKEN.
 */
import { getAllDocuments, setDocument } from './helpers/firestore-admin-rest.mjs';

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? '' : (process.argv[at + 1] || '').trim();
};

const projectId = process.env.FIREBASE_PROJECT_ID;
const id = arg('id');
const name = arg('name');
const region = arg('region');
const apply = process.argv.includes('--apply');

const fail = (message) => {
  console.error(`provision-network: ${message}`);
  process.exit(1);
};

if (!projectId) fail('set FIREBASE_PROJECT_ID (there is no default, so a run cannot land in the wrong project).');
if (!/^eco_[a-z0-9_]{2,40}$/.test(id)) fail('--id must look like eco_connecticut (lowercase letters, digits, underscores).');
if (!name) fail('--name is required, e.g. --name "Connecticut Entrepreneur Network".');
if (!region) fail('--region is required, e.g. --region "Connecticut".');

console.log(`Project: ${projectId}${apply ? '' : '   (DRY RUN — pass --apply to write)'}`);

const [networks, organizations, memberships] = await Promise.all([
  getAllDocuments(projectId, 'ecosystems'),
  getAllDocuments(projectId, 'organizations'),
  getAllDocuments(projectId, 'person_memberships'),
]);

const orgCount = (networkId) =>
  organizations.filter(({ fields }) => (fields.ecosystem_ids || []).includes(networkId)).length;
const memberCount = (networkId) =>
  memberships.filter(({ fields }) => fields.ecosystem_id === networkId && fields.status === 'active').length;

// Networks that organizations or people already point at, whether or not a
// config document exists for them. A referenced network with no document has
// no name on the server, so emails and invitations cannot name it.
const referenced = new Set([
  ...organizations.flatMap(({ fields }) => fields.ecosystem_ids || []),
  ...memberships.map(({ fields }) => fields.ecosystem_id).filter(Boolean),
]);
const documented = new Map(networks.map((network) => [network.id, network.fields]));

console.log('\nNetworks today:');
for (const networkId of [...new Set([...documented.keys(), ...referenced])].sort()) {
  const fields = documented.get(networkId);
  const label = fields ? `"${fields.name || ''}" (${fields.region || 'no region'})` : 'NO CONFIG DOCUMENT — unnamed on the server';
  console.log(`  ${networkId.padEnd(22)} ${label} — ${orgCount(networkId)} organizations, ${memberCount(networkId)} active memberships`);
}

const existing = documented.get(id);
if (existing) {
  console.log(`\n${id} already exists as "${existing.name || ''}" (${existing.region || 'no region'}). Nothing to do.`);
  if ((existing.name || '') !== name || (existing.region || '') !== region) {
    console.log('Its name or region differs from what you passed. This script does not overwrite a network — change it in Ecosystem Config.');
  }
  process.exit(0);
}

const network = {
  id,
  name,
  region,
  settings: {
    // Notes an organization logs stay with that organization unless the
    // network's operator opens this up in Ecosystem Config.
    interaction_privacy_default: 'eso_private',
  },
  portal_links: [],
  tags: [],
  created_at: new Date().toISOString(),
};

console.log(`\n${apply ? 'Creating' : 'Would create'} ecosystems/${id}:`);
console.log(JSON.stringify(network, null, 2).replace(/^/gm, '  '));

if (referenced.has(id)) {
  console.log(`\nNote: ${orgCount(id)} organizations and ${memberCount(id)} memberships already reference ${id}; this gives it a name.`);
}

if (!apply) {
  console.log('\nDry run: nothing written.');
  process.exit(0);
}

await setDocument(projectId, 'ecosystems', id, network);
console.log(`\nCreated. Platform admins will see "${name}" in the network switcher after reloading the app.`);
console.log('Next: switch to it, then add partners from Partners so each admin signs this network\'s agreements.');
