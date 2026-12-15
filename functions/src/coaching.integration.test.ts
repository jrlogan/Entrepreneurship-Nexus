import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { coachingAction, coachingFeed } from './coaching';
import { AGREEMENT_VERSIONS, ORG_REQUIRED_AGREEMENTS } from './agreements/content';

test('coaching assignment, archive, consent, retry and connector isolation', async () => {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:58080';
  const db = getFirestore(initializeApp({ projectId: 'demo-coach-' + Date.now() }));
  const scope = { organization_id: 'org', ecosystem_id: 'eco' };
  const call = (uid: string, action: string, data: Record<string, unknown> = {}) =>
    coachingAction(db, uid, { ...scope, action, ...data }) as Promise<any>;
  try {
    await db
      .doc('organizations/org')
      .set({ roles: ['eso'], ecosystem_ids: ['eco'], membership_tier: 'member' });
    for (const t of ORG_REQUIRED_AGREEMENTS)
      await db.doc('org_agreement_acceptances/org_eco_' + t).set({
        org_id: 'org',
        ecosystem_id: 'eco',
        agreement_type: t,
        version: AGREEMENT_VERSIONS[t],
      });
    for (const id of ['admin', 'coach', 'other', 'outside']) {
      await db.doc('people/' + id).set({ status: 'active', first_name: id });
      await db
        .doc('person_memberships/' + id)
        .set({
          ...scope,
          organization_id: id === 'outside' ? 'elsewhere' : 'org',
          status: 'active',
          person_id: id,
          system_role: id === 'admin' ? 'eso_admin' : 'eso_coach',
        });
    }
    await assert.rejects(call('outside', 'list'));
    await assert.rejects(call('coach', 'connect'));
    await assert.rejects(call('admin', 'create', { name: 'A', coach_id: 'outside' }));
    const { id } = await call('admin', 'create', { name: 'Confidential', coach_id: 'coach' });
    const c = { case_id: id, revision: 1 };
    assert.equal((await call('other', 'list')).cases.length, 0);
    await assert.rejects(call('other', 'detail', c));
    await assert.rejects(call('coach', 'export'));
    const session = {
      ...c,
      date: '2026-12-15',
      minutes: 45,
      private_notes: 'Secret',
      summary: 'Safe summary',
      coach_actions: 'Private',
    };
    await call('coach', 'session', session);
    await assert.rejects(call('coach', 'session', session));
    const { token } = await call('admin', 'connect');
    const feed = (after = 0) => coachingFeed(db, 'org', 'eco', token, after);
    assert.equal((await feed()).sessions.length, 0);
    await assert.rejects(call('coach', 'session', { ...session, revision: 2, release: true }));
    await call('coach', 'session', { ...session, revision: 2, release: true, permission: true });
    const data = await feed();
    assert.equal(data.sessions.length, 1);
    assert.equal(data.sessions[0].summary, 'Safe summary');
    assert.doesNotMatch(JSON.stringify(data), /Secret|Private|Confidential|coach_actions/);
    assert.equal((await feed(data.next)).sessions.length, 0);
    await assert.rejects(coachingFeed(db, 'org', 'elsewhere', token, 0));
    const archive = await call('admin', 'export');
    assert.equal(archive.sessions.length, 2);
    assert.equal(archive.sessions[0].private_notes, 'Secret');
    await call('coach', 'goal', { ...c, revision: 3, title: 'Test' });
    const goal = (await call('coach', 'detail', c)).goals[0];
    await call('coach', 'progress', { ...c, revision: 4, goal_id: goal.id, done: true });
    await call('admin', 'assign', { ...c, revision: 5, coach_id: 'other' });
    await assert.rejects(call('coach', 'detail', c));
    assert.ok((await call('other', 'detail', c)).goals[0].completed_at);
    await db.doc('partner_controls/org').set({ integration_paused: true });
    await assert.rejects(feed());
    await db.doc('partner_controls/org').set({ integration_paused: false });
    await call('admin', 'disconnect');
    await assert.rejects(feed());
    await db.doc('organizations/org').update({ membership_tier: 'referral_partner' });
    await assert.rejects(call('admin', 'list'));
    assert.equal((await call('admin', 'export')).cases.length, 1);
  } finally {
    await db.terminate();
  }
});
