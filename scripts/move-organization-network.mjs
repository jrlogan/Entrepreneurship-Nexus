/**
 * Move an organization and its staff from one network to another.
 *
 * For an organization that was set up in the wrong network. Inviting it again
 * from the Partners screen would create a second organization and leave the
 * first one, with its signed agreements, behind.
 *
 * What it changes, in one atomic commit:
 *   - the organization's `ecosystem_ids` (the old network is replaced)
 *   - each staff membership: an identical one in the new network, the old one
 *     marked revoked
 *   - each staff member's home network
 *   - one audit log entry
 *
 * What it leaves alone: agreements signed in the old network (kept as a
 * record; agreements are per network, so an admin signs again in the new one),
 * and every other organization.
 *
 * It refuses to run when the organization has anything in the old network it
 * does not know how to move: referrals, activity, clients, sign-in providers,
 * pending invitations.
 *
 * Dry run by default; pass --apply to write. Running it again with --from and
 * --to swapped moves the organization back.
 *
 * Usage:
 *   FIREBASE_PROJECT_ID=... node scripts/move-organization-network.mjs \
 *     --org ORG_ID --from eco_new_haven --to eco_connecticut [--end-personal-memberships] [--apply]
 *
 * --end-personal-memberships also ends a staff member's personal entrepreneur
 *   membership in the old network. Without it they stay in the old network as
 *   an entrepreneur, and the app may open there when they sign in.
 *
 * Auth: `gcloud auth print-access-token`, or set FIRESTORE_ACCESS_TOKEN.
 * Set FIRESTORE_EMULATOR_HOST to rehearse against the emulator.
 */
import { randomUUID } from 'node:crypto';
import { commitWrites, getAllDocuments, listRootCollections } from './helpers/firestore-admin-rest.mjs';

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? '' : (process.argv[at + 1] || '').trim();
};
const fail = (message) => {
  console.error(`move-organization-network: ${message}`);
  process.exit(1);
};

const projectId = process.env.FIREBASE_PROJECT_ID;
const orgId = arg('org');
const from = arg('from');
const to = arg('to');
const endPersonal = process.argv.includes('--end-personal-memberships');
const apply = process.argv.includes('--apply');

if (!projectId) fail('set FIREBASE_PROJECT_ID (there is no default, so a run cannot land in the wrong project).');
if (!orgId || !from || !to) fail('--org, --from and --to are all required.');
if (from === to) fail('--from and --to are the same network.');

const where = process.env.FIRESTORE_EMULATOR_HOST ? ` on the emulator at ${process.env.FIRESTORE_EMULATOR_HOST}` : '';
console.log(`Project: ${projectId}${where}${apply ? '' : '   (DRY RUN — pass --apply to write)'}`);

const collections = await listRootCollections(projectId);
const data = Object.fromEntries(await Promise.all(
  collections.filter((name) => name !== 'rate_limits').map(async (name) => [name, await getAllDocuments(projectId, name)])
));
const all = (name) => data[name] || [];

const org = all('organizations').find(({ id }) => id === orgId);
if (!org) fail(`no organization ${orgId} in ${projectId}.`);
const networkName = (id) => all('ecosystems').find((network) => network.id === id)?.fields.name || id;
if (!all('ecosystems').some(({ id }) => id === to)) fail(`network ${to} does not exist yet — create it with scripts/provision-network.mjs.`);
const orgNetworks = org.fields.ecosystem_ids || [];
if (!orgNetworks.includes(from)) fail(`${org.fields.name} is not in ${from} (it is in: ${orgNetworks.join(', ') || 'none'}).`);
if (orgNetworks.includes(to)) fail(`${org.fields.name} is already in ${to}.`);

const memberships = all('person_memberships').filter(({ fields }) => fields.status === 'active');
const staff = memberships.filter(({ fields }) => fields.organization_id === orgId && fields.ecosystem_id === from);
const staffIds = new Set(staff.map(({ fields }) => fields.person_id));
const personal = memberships.filter(({ fields }) =>
  staffIds.has(fields.person_id) && fields.ecosystem_id === from && !fields.organization_id && fields.system_role === 'entrepreneur');

// --- Anything this script cannot move stops it --------------------------------
const HANDLED = new Set(['organizations', 'people', 'person_memberships', 'ecosystems']);
// Records of what happened; they stay as they were written.
const HISTORY = new Set(['org_agreement_acceptances', 'agreement_acceptances', 'audit_logs', 'notice_queue', 'consent_events', 'pilot_audit', 'external_ref_index', 'feedback']);
const blockers = [];
for (const [name, docs] of Object.entries(data)) {
  if (HANDLED.has(name) || HISTORY.has(name)) continue;
  const found = docs.filter((doc) =>
    (doc.id.includes(orgId) || JSON.stringify(doc.fields).includes(orgId)) && !(name === 'invites' && doc.fields.status !== 'pending'));
  if (found.length) blockers.push(`${found.length} in ${name}: ${found.slice(0, 5).map(({ id }) => id).join(', ')}`);
}
const clients = all('people').filter(({ id, fields }) =>
  !staffIds.has(id) && (fields.external_refs || []).some((ref) => ref.owner_org_id === orgId));
if (clients.length) blockers.push(`${clients.length} people this organization added to the network`);
const managed = all('organizations').filter(({ fields }) => (fields.managed_by_ids || []).includes(orgId));
if (managed.length) blockers.push(`${managed.length} ventures this organization manages`);

const keys = await getAllDocuments(projectId, `organizations/${orgId}/api_keys`);
const activeKeys = keys.filter(({ fields }) => fields.status === 'active').length;

// --- The plan -------------------------------------------------------------------
const now = new Date().toISOString();
const writes = [];
const plan = [];
const add = (line, write) => { plan.push(line); if (write) writes.push(write); };

const nextNetworks = [...new Set(orgNetworks.map((id) => (id === from ? to : id)))];
add(`${org.fields.name}: networks ${JSON.stringify(orgNetworks)} → ${JSON.stringify(nextNetworks)}`, {
  path: `organizations/${orgId}`, updateTime: org.updateTime, fields: { ecosystem_ids: nextNetworks, updated_at: now },
});

const ended = new Set();
const person = (id) => all('people').find((doc) => doc.id === id);
const personName = (id) => [person(id)?.fields.first_name, person(id)?.fields.last_name].filter(Boolean).join(' ') || id;
for (const membership of staff) {
  const { person_id: personId, system_role: role } = membership.fields;
  const nextId = `${personId}_${to}_${orgId}`;
  add(`${personName(personId)}: ${role} of ${org.fields.name} in ${networkName(to)}`, {
    path: `person_memberships/${nextId}`,
    fields: { ...membership.fields, id: nextId, ecosystem_id: to, status: 'active', joined_at: now, updated_at: now },
  });
  add(`${personName(personId)}: the same role in ${from} ends`, {
    path: `person_memberships/${membership.id}`, updateTime: membership.updateTime, fields: { status: 'revoked', updated_at: now },
  });
  ended.add(membership.id);
}
for (const membership of personal) {
  const name = personName(membership.fields.person_id);
  if (endPersonal) {
    add(`${name}: personal entrepreneur membership in ${from} ends`, {
      path: `person_memberships/${membership.id}`, updateTime: membership.updateTime, fields: { status: 'revoked', updated_at: now },
    });
    ended.add(membership.id);
  } else {
    plan.push(`WARNING ${name} keeps a personal entrepreneur membership in ${from}, and the app may open there. Add --end-personal-memberships to end it.`);
  }
}
for (const personId of staffIds) {
  const doc = person(personId);
  if (!doc) { blockers.push(`staff member ${personId} has no people record`); continue; }
  const networks = memberships.filter(({ id, fields }) => fields.person_id === personId && !ended.has(id)).map(({ fields }) => fields.ecosystem_id);
  const nextIds = [...new Set([...networks, to])].sort();
  add(`${personName(personId)}: home network ${doc.fields.ecosystem_id || '(none)'} → ${to}; networks ${JSON.stringify(doc.fields.ecosystem_ids || [])} → ${JSON.stringify(nextIds)}`, {
    path: `people/${personId}`, updateTime: doc.updateTime, fields: { ecosystem_id: to, ecosystem_ids: nextIds, updated_at: now },
  });
}
const auditId = randomUUID();
writes.push({
  path: `audit_logs/${auditId}`, exists: false,
  fields: { id: auditId, action: 'organization_network_moved', actor_person_id: 'script:move-organization-network', details: { organization_id: orgId, from, to, people: [...staffIds] }, created_at: now },
});

console.log(`\nMove ${org.fields.name} (${orgId}) from ${networkName(from)} to ${networkName(to)}`);
for (const line of plan) console.log(`  - ${line}`);
console.log('  - one audit log entry');

const signed = all('org_agreement_acceptances').filter(({ fields }) => fields.org_id === orgId && fields.ecosystem_id === to && !fields.revoked_at);
console.log(`\nAgreements signed in ${to}: ${signed.length ? signed.map(({ fields }) => `${fields.agreement_type}@${fields.version}`).join(', ') : 'none — an admin signs them at next sign-in'}`);
console.log(activeKeys
  ? `API keys: ${activeKeys} active. They are REFUSED from the moment of the move until an admin has signed in ${to}.`
  : 'API keys: none active, so no connected system is interrupted.');

if (blockers.length) {
  console.log('\nCannot move. These belong to the old network and this script does not move them:');
  for (const line of blockers) console.log(`  - ${line}`);
  process.exit(1);
}
if (!apply) {
  console.log('\nDry run: nothing written.');
  process.exit(0);
}
await commitWrites(projectId, writes);
console.log(`\nMoved (${writes.length} writes, one commit).`);
