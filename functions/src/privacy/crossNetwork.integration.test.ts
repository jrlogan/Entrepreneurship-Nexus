/**
 * The loader behind "work across networks", against the Firestore emulator:
 * what it fetches for the policy, from the documents the app really writes.
 * The rules themselves are covered in policy.test.ts.
 */
import * as admin from 'firebase-admin';
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { AGREEMENT_VERSIONS, ORG_REQUIRED_AGREEMENTS } from '../agreements/content';
import { computeNetworkStats, type StatsInput } from '../metrics/networkStats';
import { loadViewData, resolveViewer } from './networkView';
import { buildNetworkView } from './policy';

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
if (!admin.apps.length) admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-entrepreneurship-nexus' });
const db = admin.firestore();

const stamp = Date.now();
const id = (name: string) => `${name}_${stamp}`;
const [MAKERS, CITY, HAVEN, PARTNER, VENTURE, FOUNDER] = ['makers', 'city', 'haven', 'partner', 'venture', 'founder'].map(id);
const profile = db.collection('network_profiles').doc(FOUNDER);

const viewAs = async (org: string, network: string) => {
  const viewer = await resolveViewer(db, `staff_${org}`, network, org);
  assert.ok(viewer);
  const data = await loadViewData(db, viewer);
  return { data, view: buildNetworkView(viewer, data) };
};

before(async () => {
  const put = (path: string, data: object) => db.doc(path).set(data);
  for (const org of [HAVEN, PARTNER]) {
    await put(`organizations/${org}`, { id: org, name: org, roles: ['eso'], ecosystem_ids: [MAKERS, CITY], status: 'active' });
    await put(`people/staff_${org}`, { id: `staff_${org}`, system_role: 'eso_staff', organization_id: org, ecosystem_ids: [MAKERS, CITY] });
    for (const network of [MAKERS, CITY]) {
      await put(`person_memberships/staff_${org}_${network}_${org}`, { person_id: `staff_${org}`, ecosystem_id: network, organization_id: org, system_role: 'eso_staff', status: 'active' });
      for (const type of ORG_REQUIRED_AGREEMENTS) {
        await put(`org_agreement_acceptances/${org}_${network}_${type}`, {
          org_id: org, ecosystem_id: network, agreement_type: type, version: AGREEMENT_VERSIONS[type], status: 'active',
        });
      }
    }
  }
  await put(`organizations/${VENTURE}`, { id: VENTURE, name: 'Startup', roles: [], ecosystem_ids: [MAKERS, CITY], status: 'active' });
  await put(`people/${FOUNDER}`, { id: FOUNDER, first_name: 'Fran', system_role: 'entrepreneur', organization_id: VENTURE, ecosystem_ids: [MAKERS, CITY] });
  await put(`interactions/${id('made')}`, { id: id('made'), organization_id: VENTURE, author_org_id: HAVEN, ecosystem_id: MAKERS, type: 'meeting', date: '2026-12-01', visibility: 'network_shared', note_confidential: false, notes: 'Prototype' });
  await put(`participations/${id('residency')}`, { id: id('residency'), provider_org_id: HAVEN, recipient_person_id: FOUNDER, ecosystem_id: MAKERS, name: 'Residency', participation_type: 'program', status: 'active', start_date: '2026-11-01' });
  await put(`interactions/${id('talk')}`, { id: id('talk'), organization_id: VENTURE, author_org_id: PARTNER, ecosystem_id: CITY, type: 'call', date: '2026-12-02', visibility: 'network_shared', note_confidential: false, notes: 'Partner note' });
});

const ids = (rows: Array<{ id: string }>) => rows.map((r) => r.id).sort();

describe('one meeting, logged once', () => {
  it('shows its own organization everywhere it works, and no partner until the founder connects', async () => {
    const own = (await viewAs(HAVEN, CITY)).view;
    assert.deepEqual(ids(own.interactions), [id('made')]);
    assert.equal(own.interactions[0].notes, 'Prototype');
    assert.deepEqual(ids(own.participations), [id('residency')]);
    assert.deepEqual(ids((await viewAs(PARTNER, CITY)).view.interactions), [id('talk')]);
  });

  it('shows partners the fact once both networks are connected, and counts it once', async () => {
    await profile.set({ person_id: FOUNDER, cross_network_ecosystems: [CITY] });
    assert.deepEqual(ids((await viewAs(PARTNER, CITY)).view.interactions), [id('talk')], 'one end is not enough');

    await profile.set({ person_id: FOUNDER, cross_network_ecosystems: [CITY, MAKERS] });
    const { view, data } = await viewAs(PARTNER, CITY);
    const made = view.interactions.find((i) => i.id === id('made'));
    assert.equal(made?._access, 'fact');
    assert.equal(made?.notes, '');
    assert.equal(made?.ecosystem_id, MAKERS);
    assert.equal(view.participations[0]?.name, '');
    assert.equal((await viewAs(HAVEN, CITY)).view.interactions.find((i) => i.id === id('talk'))?._access, 'fact');
    assert.equal(computeNetworkStats(data as unknown as StatsInput).activity.shared_facts, 1);
  });

  it('stops when the founder leaves the other network', async () => {
    await profile.set({ person_id: FOUNDER, cross_network_ecosystems: [CITY, MAKERS], withdrawn_ecosystems: [MAKERS] });
    assert.deepEqual(ids((await viewAs(PARTNER, CITY)).view.interactions), [id('talk')]);
  });
});
