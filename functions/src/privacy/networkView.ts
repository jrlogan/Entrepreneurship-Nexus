import { paused } from '../pilotAccess';
import { recordAccess, blocked } from '../trust';
import { mailbox } from '../outreach';
/**
 * getNetworkView — the redacting read path.
 *
 * Signed-in users read other organizations' records through this function,
 * never directly: Firestore rules only let an organization read the records
 * it wrote itself (see firestore.rules). The function loads one network's
 * data with the Admin SDK and returns exactly what the compact lets the
 * caller see, via the shared policy in ./policy.ts.
 *
 * POST { ecosystem_id, acting_org_id? } with a Firebase ID token.
 */
import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import {
  buildNetworkView,
  isStaffRole,
  ventureOrgIdsFor,
  type CrossNetworkData,
  type NetworkData,
  type Viewer,
  type ViewerRole,
  type PolicyConsentGrant,
} from './policy';
import { evaluateOrgSignatures, getOrgSignatureStatus } from '../agreements/orgSignatures';
import { membershipTierOf } from '../agreements/content';
import { computeNetworkStats, type StatsInput } from '../metrics/networkStats';

const VIEWER_ROLES: ViewerRole[] = ['platform_admin', 'ecosystem_manager', 'eso_admin', 'eso_staff', 'eso_coach', 'entrepreneur'];

const setCors = (res: any) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.set('Access-Control-Allow-Methods', 'POST,OPTIONS');
};

const bearer = (req: any): string | null => {
  const header = req.get('authorization') || req.get('Authorization');
  return header && header.startsWith('Bearer ') ? header.slice(7).trim() : null;
};

type Doc = Record<string, any> & { id: string };
const docs = (snap: admin.firestore.QuerySnapshot): Doc[] =>
  snap.docs.map((d) => ({ ...d.data(), id: d.id }));

const unionById = (...lists: Doc[][]): Doc[] => {
  const byId = new Map<string, Doc>();
  lists.flat().forEach((d) => byId.set(d.id, d));
  return Array.from(byId.values());
};

/**
 * Resolve who is asking and in what capacity, from the server's own records.
 * The client may name which of its organizations it is acting for, but only
 * among organizations it actually holds a membership in.
 */
export const resolveViewer = async (
  db: admin.firestore.Firestore,
  uid: string,
  ecosystemId: string,
  requestedOrgId?: string | null,
): Promise<Viewer | null> => {
  const personSnap = await db.collection('people').doc(uid).get();
  if (!personSnap.exists) return null;
  const person = personSnap.data() || {};
  const globalRole = person.system_role as ViewerRole;

  const membershipSnap = await db.collection('person_memberships').where('person_id', '==', uid).get();
  const memberships = membershipSnap.docs
    .map((d) => d.data())
    .filter((m) => m.ecosystem_id === ecosystemId && (m.status || 'active') === 'active');

  const ecosystemIds: string[] = Array.isArray(person.ecosystem_ids)
    ? person.ecosystem_ids
    : [person.ecosystem_id].filter(Boolean);
  const isMember = globalRole === 'platform_admin' || memberships.length > 0 || ecosystemIds.includes(ecosystemId);
  if (!isMember) return null;

  const primaryOrg = person.organization_id || person.primary_organization_id || null;
  const allowedOrgs = new Set<string>([
    ...memberships.map((m) => m.organization_id).filter((id: string) => id && id !== 'none'),
    ...(primaryOrg ? [primaryOrg] : []),
  ]);
  const orgId = requestedOrgId && allowedOrgs.has(requestedOrgId)
    ? requestedOrgId
    : (memberships.find((m) => m.organization_id && m.organization_id !== 'none')?.organization_id || primaryOrg);

  const membershipRole = memberships.find((m) => m.organization_id === orgId)?.system_role as ViewerRole | undefined;
  const role = (globalRole === 'platform_admin' ? 'platform_admin' : (membershipRole || globalRole)) as ViewerRole;
  if (!VIEWER_ROLES.includes(role)) return null;

  const isStaff = ['eso_admin', 'eso_staff', 'eso_coach'].includes(role);
  if (isStaff && await paused(db, orgId)) return null;
  const signature = isStaff && orgId ? await getOrgSignatureStatus(db, orgId, ecosystemId) : null;
  const orgHasSigned = signature ? signature.signed : true;

  return { personId: uid, orgId: orgId || null, role, ecosystemId, orgHasSigned, ...(signature ? { orgTier: signature.tier } : {}) };
};

/** Load everything the policy needs for one network. */
export const loadNetworkData = async (db: admin.firestore.Firestore, ecosystemId: string): Promise<NetworkData> => {
  const [
    peopleByIds, peopleByLegacy, orgs, interactions, participations, referrals, grants, profiles, sharers, withdrawn, signatures, suspended,
  ] = await Promise.all([
    db.collection('people').where('ecosystem_ids', 'array-contains', ecosystemId).get(),
    db.collection('people').where('ecosystem_id', '==', ecosystemId).get(),
    db.collection('organizations').where('ecosystem_ids', 'array-contains', ecosystemId).get(),
    db.collection('interactions').where('ecosystem_id', '==', ecosystemId).get(),
    db.collection('participations').where('ecosystem_id', '==', ecosystemId).get(),
    db.collection('referrals').where('ecosystem_id', '==', ecosystemId).get(),
    db.collection('consent_policies').where('is_active', '==', true).get(),
    db.collection('network_profiles').where('directory_listed_ecosystems', 'array-contains', ecosystemId).get(),
    db.collection('network_profiles').where('detail_sharing_ecosystems', 'array-contains', ecosystemId).get(),
    db.collection('network_profiles').where('withdrawn_ecosystems', 'array-contains', ecosystemId).get(),
    db.collection('org_agreement_acceptances').where('ecosystem_id', '==', ecosystemId).get(),
    db.collection('partner_controls').where('suspended','==',true).select().get(),
  ]);

  const pausedIds = new Set(suspended.docs.map(d=>d.id));
  const signaturesByOrg = new Map<string, FirebaseFirestore.DocumentData[]>();
  signatures.docs.forEach((d) => {
    const orgId = d.get('org_id') as string | undefined;
    if (!orgId || pausedIds.has(orgId) || d.id !== orgId+'_'+ecosystemId+'_'+d.get('agreement_type')) return;
    signaturesByOrg.set(orgId, [...(signaturesByOrg.get(orgId) || []), d.data()]);
  });
  const tierByOrg = new Map(orgs.docs.map((d) => [d.id, membershipTierOf(d.data())]));
  const signedOrgIds = Array.from(signaturesByOrg.entries())
    .filter(([orgId, sigs]) => evaluateOrgSignatures(sigs, tierByOrg.get(orgId) || 'member').signed)
    .map(([orgId]) => orgId);

  const consentGrants: PolicyConsentGrant[] = grants.docs.map((d) => {
    const g = d.data();
    return {
      resource_id: g.resource_id,
      viewer_id: g.viewer_id,
      is_active: g.is_active === true,
      ecosystem_id: g.ecosystem_id || null,
    };
  });

  return {
    people: unionById(docs(peopleByIds), docs(peopleByLegacy))
      .filter((p) => p.status !== 'revoked' && !p.merged_into)
      // organization_id is canonical; older person docs only carry the legacy alias.
      .map((p) => ({ ...p, organization_id: p.organization_id || p.primary_organization_id || '' })) as NetworkData['people'],
    organizations: docs(orgs).filter((o) => o.status !== 'archived' && !o.merged_into) as NetworkData['organizations'],
    interactions: docs(interactions) as NetworkData['interactions'],
    participations: docs(participations) as NetworkData['participations'],
    referrals: docs(referrals) as NetworkData['referrals'],
    consentGrants,
    directoryListedPersonIds: profiles.docs.map((d) => d.get('person_id') || d.id),
    detailSharingPersonIds: sharers.docs.map((d) => d.get('person_id') || d.id),
    withdrawnPersonIds: withdrawn.docs.map((d) => d.get('person_id') || d.id),
    signedOrgIds,
  };
};

const chunks = <T>(list: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/**
 * Candidates from other networks for a staff viewer: their organization's own
 * records, and records about founders who connected this network with others.
 * The policy decides which of them show (`crossNetworkRecords`).
 */
export const loadCrossNetworkData = async (
  db: admin.firestore.Firestore,
  viewer: Viewer,
  data: NetworkData,
): Promise<CrossNetworkData | undefined> => {
  const eco = viewer.ecosystemId;
  if (!viewer.orgId || !isStaffRole(viewer.role)) return undefined;

  const connectedHere = docs(await db.collection('network_profiles')
    .where('cross_network_ecosystems', 'array-contains', eco).get());
  const listOf = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && !!v) : [];
  const connectedPersonIds: Record<string, string[]> = {};
  const withdrawnPersonIds: Record<string, string[]> = {};
  const add = (map: Record<string, string[]>, network: string, id: string) => { (map[network] ??= []).push(id); };
  connectedHere.forEach((profile) =>
    listOf(profile.cross_network_ecosystems).forEach((network) => add(connectedPersonIds, network, profile.person_id || profile.id)));

  // Only founders who connected this network with at least one other.
  const founderIds = new Set(connectedHere
    .filter((profile) => listOf(profile.cross_network_ecosystems).some((network) => network !== eco))
    .map((profile) => String(profile.person_id || profile.id)));
  const founders = data.people.filter((p) => founderIds.has(p.id));
  const orgsById = new Map(data.organizations.map((o) => [o.id, o]));
  const ventureIds = [...new Set(founders.flatMap((p) => ventureOrgIdsFor(p, orgsById)))];
  // Someone else at the same venture may have left one of the networks.
  const ventures = new Set(ventureIds);
  const teamIds = data.people
    .filter((p) => founderIds.has(p.id) || ventureOrgIdsFor(p, orgsById).some((id) => ventures.has(id)))
    .map((p) => p.id);
  const personIds = founders.map((p) => p.id);

  const about = (collection: string, field: string, ids: string[]) =>
    chunks(ids, 30).map((part) => db.collection(collection).where(field, 'in', part).get());
  const by = (collection: string, field: string) => [db.collection(collection).where(field, '==', viewer.orgId).get()];
  const load = async (queries: Array<Promise<admin.firestore.QuerySnapshot>>) =>
    unionById(...(await Promise.all(queries)).map(docs)).filter((r) => r.ecosystem_id && r.ecosystem_id !== eco);

  const [interactions, participations, team] = await Promise.all([
    load([
      ...by('interactions', 'author_org_id'),
      ...about('interactions', 'organization_id', ventureIds),
      ...about('interactions', 'subject_person_id', personIds),
    ]),
    load([
      ...by('participations', 'provider_org_id'),
      ...about('participations', 'recipient_org_id', ventureIds),
      ...about('participations', 'recipient_person_id', personIds),
    ]),
    teamIds.length ? db.getAll(...teamIds.map((id) => db.collection('network_profiles').doc(id))) : Promise.resolve([]),
  ]);
  team.forEach((doc) => listOf(doc.get('withdrawn_ecosystems')).forEach((network) => add(withdrawnPersonIds, network, doc.id)));

  // Did each author sign in the network its record is filed under? Only
  // networks a founder connected matter; own records need no signature.
  const signedHere = new Set(data.signedOrgIds || []);
  const pairs = new Map<string, [string, string]>();
  [...interactions.map((i) => [i.ecosystem_id, i.author_org_id]), ...participations.map((p) => [p.ecosystem_id, p.provider_org_id])]
    .forEach(([network, orgId]) => {
      if (connectedPersonIds[network] && signedHere.has(orgId)) pairs.set(network + '|' + orgId, [network, orgId]);
    });
  const signedOrgIds: Record<string, string[]> = {};
  await Promise.all([...pairs.values()].map(async ([network, orgId]) => {
    if ((await getOrgSignatureStatus(db, orgId, network)).signed) add(signedOrgIds, network, orgId);
  }));

  return {
    interactions: interactions as unknown as CrossNetworkData['interactions'],
    participations: participations as unknown as CrossNetworkData['participations'],
    connectedPersonIds,
    withdrawnPersonIds,
    signedOrgIds,
  };
};

/** One network's data as `viewer` needs it, with candidates from other networks. */
export const loadViewData = async (db: admin.firestore.Firestore, viewer: Viewer): Promise<NetworkData> => {
  const data = await loadNetworkData(db, viewer.ecosystemId);
  return { ...data, crossNetwork: await loadCrossNetworkData(db, viewer, data) };
};

export const getNetworkView = onRequest({ invoker: 'public' }, async (req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }

  const token = bearer(req);
  if (!token) { res.status(401).json({ error: 'Authentication required' }); return; }

  let uid: string;
  try {
    uid = (await admin.auth().verifyIdToken(token)).uid;
  } catch {
    res.status(401).json({ error: 'Invalid authentication token' });
    return;
  }

  const ecosystemId = typeof req.body?.ecosystem_id === 'string' ? req.body.ecosystem_id.trim() : '';
  if (!ecosystemId) { res.status(400).json({ error: 'ecosystem_id is required' }); return; }

  const db = admin.firestore();
  const viewer = await resolveViewer(db, uid, ecosystemId, req.body?.acting_org_id || null);
  if (!viewer) { res.status(403).json({ error: 'You are not a member of this network' }); return; }

  const data = await loadViewData(db, viewer);
  const view = buildNetworkView(viewer, data);
  // Contact fields supplied on the formal introduction stay off the
  // shared referral document, including its notes and webhook payloads.
  if (viewer.orgId && viewer.orgHasSigned && ['eso_admin', 'eso_staff', 'eso_coach'].includes(viewer.role)) {
    const accepted = view.referrals.filter(r => r._access === 'full' && r.receiving_org_id === viewer.orgId &&
      r.entrepreneur_agreed === true && ['accepted', 'completed'].includes(r.status || ''));
    if (accepted.length) {
      const contacts = await db.getAll(...accepted.map(r => db.collection('referral_contacts').doc(r.id)));
      contacts.forEach((doc, i) => {
        if (doc.exists && doc.get('receiving_org_id') === viewer.orgId && doc.get('ecosystem_id') === ecosystemId) {
          Object.assign(accepted[i], { introduction_contact: { email: doc.get('email'), phone: doc.get('phone') } });
        }
      });
    }
    const recipients = view.people.filter(p => p.email && p._visibility === 'works_with');
    const emails = new Set(recipients.map(p => p.email!));
    for (const r of accepted) if ((r as any).introduction_contact?.email) emails.add((r as any).introduction_contact.email);
    const hidden = new Set<string>();
    if (emails.size) {
      const prefs = await db.getAll(...Array.from(emails, email => db.collection('outreach_preferences').doc(mailbox(email))));
      for (const doc of prefs) if (blocked(doc.data(), viewer.orgId)) hidden.add(doc.id);
    }
    const disclosed: string[] = [];
    for (const p of recipients) {
      if (hidden.has(mailbox(p.email!))) delete p.email;
      else disclosed.push(p.id);
    }
    for (const r of accepted) {
      const contact = (r as any).introduction_contact;
      if (!contact) continue;
      if (contact.email && hidden.has(mailbox(contact.email))) delete (r as any).introduction_contact;
      else if (r.subject_person_id) disclosed.push(r.subject_person_id);
    }
    await recordAccess(db, viewer.orgId, ecosystemId, disclosed, 'Partner network view');
  }
  res.json({
    ok: true,
    viewer: { role: viewer.role, org_id: viewer.orgId, ecosystem_id: viewer.ecosystemId, org_has_signed: viewer.orgHasSigned !== false },
    ...view,
  });
});

/**
 * getNetworkStats — anonymous aggregate statistics for one network.
 *
 * POST { ecosystem_id, from?, to? } with a Firebase ID token. For partner
 * staff whose organization has signed the agreements, and network operators.
 * Computed over every partner's records; only counts are returned
 * (functions/src/metrics/networkStats.ts).
 */
export const getNetworkStats = onRequest({ invoker: 'public' }, async (req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }

  const token = bearer(req);
  if (!token) { res.status(401).json({ error: 'Authentication required' }); return; }
  let uid: string;
  try {
    uid = (await admin.auth().verifyIdToken(token)).uid;
  } catch {
    res.status(401).json({ error: 'Invalid authentication token' });
    return;
  }

  const ecosystemId = typeof req.body?.ecosystem_id === 'string' ? req.body.ecosystem_id.trim() : '';
  if (!ecosystemId) { res.status(400).json({ error: 'ecosystem_id is required' }); return; }
  const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const window = {
    ...(isDate(req.body?.from) ? { from: req.body.from as string } : {}),
    ...(isDate(req.body?.to) ? { to: req.body.to as string } : {}),
  };

  const db = admin.firestore();
  const viewer = await resolveViewer(db, uid, ecosystemId, req.body?.acting_org_id || null);
  if (!viewer || viewer.role === 'entrepreneur') {
    res.status(403).json({ error: 'Network statistics are available to partner staff and network operators' });
    return;
  }
  if (viewer.orgHasSigned === false) {
    res.status(403).json({ error: 'Your organization sees network statistics once it has signed the network agreements', reason: 'agreements_unsigned' });
    return;
  }

  const data = await loadNetworkData(db, ecosystemId);
  res.json({ ok: true, stats: computeNetworkStats(data as unknown as StatsInput, window) });
});
