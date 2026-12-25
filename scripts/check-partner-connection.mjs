#!/usr/bin/env node
/**
 * Is an organization connected to the network, and does its key work?
 *
 *   # Read-only. Safe against production: only GET requests, no personal data printed.
 *   NEXUS_API_KEY=… node scripts/check-partner-connection.mjs --org org_x --network eco_y
 *
 *   # The twelve checks in docs/partner-api/AI_AGENT_ACCEPTANCE_TEST.md, with
 *   # invented people. Refuses to run against production.
 *   NEXUS_INVITE_CODE=… node scripts/check-partner-connection.mjs --full --name MakeHaven
 *
 * The environment follows the key: sk_live_ keys go to production, everything
 * else to the sandbox. FIREBASE_FUNCTIONS_BASE_URL overrides it (emulator).
 *
 * --full uses NEXUS_API_KEY with --org if given, otherwise mints a sandbox
 * organization called --name; it always mints a second one to play the partner.
 * Set NEXUS_KEY_FILE to a new path to keep the key it mints for --name.
 */
import { writeFileSync } from 'node:fs';

const PRODUCTION = 'https://us-central1-entrepreneurship-nexus.cloudfunctions.net';
const SANDBOX = 'https://us-central1-entrepreneurship-nexus-staging.cloudfunctions.net';

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? '' : (process.argv[at + 1] || '');
};
const full = process.argv.includes('--full');
let key = process.env.NEXUS_API_KEY || '';
let org = arg('org');
const base = (process.env.FIREBASE_FUNCTIONS_BASE_URL || (key.startsWith('sk_live_') ? PRODUCTION : SANDBOX)).replace(/\/$/, '');
const local = /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(base);
const network = arg('network') || 'eco_connecticut';
const source = arg('source') || 'makehaven_civicrm';

const stop = (message) => { console.error(message); process.exit(2); };
if (full && base !== SANDBOX && !local) stop('--full writes test records, so it runs only against the sandbox or a local emulator.');
if (full && key.startsWith('sk_live_')) stop('--full refuses production keys.');
if (key && !org) stop('Pass --org with the organization id the key belongs to.');
if (!full && !key) stop('Set NEXUS_API_KEY, or use --full to test with a new sandbox organization.');

const call = async (method, path, { as, query, body } = {}) => {
  const url = `${base}/${path}${query ? `?${new URLSearchParams(query)}` : ''}`;
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(as ? { 'X-Nexus-API-Key': as } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

let failed = 0;
const check = (label, ok, res) => {
  if (!ok) failed += 1;
  // Print the reason, never the records in the response.
  const why = ok ? '' : ` — HTTP ${res?.status} ${res?.body?.reason || res?.body?.error || ''}`;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${why}`);
};

async function readOnly() {
  const terms = await call('GET', 'getConsentTerms');
  check('The network answers and publishes its consent terms', terms.status === 200 && !!terms.body.terms_hash, terms);

  const destinations = await call('GET', 'partnerListDestinations', { as: key, query: { ecosystem_id: network } });
  check(`The key is accepted, and the organization is a signed member of ${network}`, destinations.status === 200, destinations);
  if (destinations.status === 200) console.log(`      ${destinations.body.destinations.length} other organizations can receive referrals there.`);
  if (destinations.body.reason === 'agreements_required') {
    console.log('      An admin of the organization must sign the agreements in EVERY network it belongs to. The key then works; no new key is needed.');
  }

  const provider = await call('GET', 'oidcGetProvider', { query: { provider_id: `oidc_${org}` } });
  check('Sign-in with this organization is registered', provider.status === 200, provider);
  if (provider.status === 200) {
    const { authorization_endpoint: authorize, scopes, ref_sources: refs = {} } = provider.body.provider;
    console.log(`      Sign-in page: ${authorize}`);
    console.log(`      Scopes: ${(scopes || []).join(' ')}`);
    console.log(`      Record matching: ${JSON.stringify(refs)}`);
    check(`Sign-in matches the people pushed as "${source}"`, refs.civi_contact_id === source || Object.values(refs).includes(source), provider);
  }
}

async function mint(name) {
  const res = await call('POST', 'provisionDemoAgency', { body: { name, invite_code: process.env.NEXUS_INVITE_CODE } });
  if (res.status !== 201) stop(`Could not create the sandbox organization "${name}": HTTP ${res.status} ${res.body.error || ''}`);
  return { org: res.body.organization.id, key: res.body.api_key };
}

async function twelveChecks() {
  if (!key) {
    const name = arg('name');
    if (!name) stop('Pass --name, or NEXUS_API_KEY with --org.');
    ({ org, key } = await mint(name));
    console.log(`Created sandbox organization ${org}.`);
    if (process.env.NEXUS_KEY_FILE) {
      writeFileSync(process.env.NEXUS_KEY_FILE, `${key}\n`, { mode: 0o600, flag: 'wx' });
      console.log(`Its key is in ${process.env.NEXUS_KEY_FILE}.`);
    }
  }
  const partner = await mint('Connection Check Partner');

  // New ids each run, so a second run starts clean.
  const run = Date.now().toString(36);
  const ref = (id) => ({ source, id: `check-${run}-${id}` });
  const push = (id, extra = {}, as = key) => call('POST', 'partnerUpsertPerson', {
    as,
    body: {
      external_ref: ref(id), ecosystem_id: network, eso_org_id: org,
      first_name: 'Check', last_name: `Person ${run} ${id}`, email: `check.${run}.${id.toLowerCase()}@example.com`, ...extra,
    },
  });
  const t1 = ref('T1');

  const created = await push('T1');
  check('1. Add an entrepreneur', created.status === 201 && created.body.action === 'created', created);
  const again = await push('T1');
  check('2. Sending again makes no duplicate', again.body.action === 'updated' && again.body.nexus_id === created.body.nexus_id, again);
  const renamed = await push('T1', { last_name: 'Corrected' });
  const read = await call('GET', 'partnerGetPerson', { as: key, query: { ...t1, ecosystem_id: network } });
  check('3. Corrections are saved', renamed.body.action === 'updated' && read.body.person?.last_name === 'Corrected', renamed);
  check('4. Reading back shows only our own record ids', read.status === 200 && !!read.body.person?.consent
    && read.body.person.external_refs?.length > 0 && read.body.person.external_refs.every((r) => r.source === source), read);

  const join = (id, type) => call('POST', 'partnerUpsertParticipation', {
    as: key,
    body: {
      person_external_ref: ref(id), participation_external_ref: ref(`${id}-membership`), ecosystem_id: network, eso_org_id: org,
      participation_type: type, name: 'Membership', status: 'active', start_date: '2026-12-01',
    },
  });
  const early = await join('NOBODY', 'membership');
  const joined = await join('T1', 'membership');
  check('5. Memberships need the person first, then save', early.status === 404 && joined.status === 201, joined);
  const badType = await join('T1', 'mentorship');
  check('6. Unknown program types are refused', badType.status === 400, badType);

  const noKey = await push('T1', {}, '');
  const otherOrg = await push('T1', { eso_org_id: partner.org });
  check('7. No key, or another organization\'s id, is refused', noKey.status === 401 && otherOrg.status === 403, otherOrg);

  const terms = await call('GET', 'getConsentTerms');
  const consent = { agreed: true, terms_hash: terms.body.terms_hash, directory_listing: true, share_details: false };
  const agreed = await push('T2', { consent });
  const outdated = await push('T3', { consent: { ...consent, terms_hash: '0'.repeat(64) } });
  check('8. Consent is recorded, and never against old terms', agreed.body.consent?.terms_accepted === true && agreed.body.consent.directory_listed === true
    && outdated.body.consent_terms_outdated === true && outdated.body.consent?.terms_accepted === false, agreed);

  const refer = (extra) => call('POST', 'partnerCreateReferral', {
    as: key,
    body: { ecosystem_id: network, person_external_ref: t1, receiving_org_id: partner.org, notes: 'Connection check.', referral_external_ref: ref('R1'), ...extra },
  });
  const unasked = await refer({});
  const sent = await refer({ entrepreneur_agreed: true });
  const resent = await refer({ entrepreneur_agreed: true });
  const referralId = sent.body.referral_id;
  check('9. Referrals need the entrepreneur\'s yes, and are not duplicated', unasked.status === 400 && sent.status === 201
    && !!referralId && resent.body.referral_id === referralId, sent);

  const inbox = await call('GET', 'partnerListReferrals', { as: partner.key, query: { ecosystem_id: network, direction: 'incoming', status: 'pending' } });
  check('10. The partner receives it', (inbox.body.referrals || []).some((r) => (r.referral_id || r.id) === referralId), inbox);

  const answer = (as, status, extra = {}) => call('POST', 'partnerUpdateReferral', { as, body: { referral_id: referralId, status, ...extra } });
  const skipped = await answer(partner.key, 'completed');
  const accepted = await answer(partner.key, 'accepted', { response_notes: 'Happy to help.' });
  const notTheirs = await answer(key, 'accepted');
  const completed = await answer(partner.key, 'completed', { outcome: 'service_delivered' });
  check('11. Only the partner can answer, in order', skipped.status === 409 && accepted.status === 200 && notTheirs.status === 404 && completed.status === 200, completed);

  const log = () => call('POST', 'partnerLogActivity', {
    as: key,
    body: { ecosystem_id: network, person_external_ref: t1, activity_external_ref: ref('M1'), type: 'meeting', date: '2026-12-01', share_fact: true, notes: 'Connection check.' },
  });
  const logged = await log();
  const relogged = await log();
  check('12. Activity is logged once', logged.status === 201 && relogged.status === 200 && relogged.body.activity_id === logged.body.activity_id, logged);
}

console.log(`Checking ${base === PRODUCTION ? 'PRODUCTION (read-only)' : local ? 'the local emulator' : 'the sandbox'} — network ${network}\n`);
await (full ? twelveChecks() : readOnly());
console.log(failed ? `\n${failed} failed.` : '\nAll passed.');
process.exit(failed ? 1 : 0);
