"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const coaching_1 = require("./coaching");
const content_1 = require("./agreements/content");
(0, node_test_1.test)('coaching assignment, archive, consent, retry and connector isolation', async () => {
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:58080';
    const db = (0, firestore_1.getFirestore)((0, app_1.initializeApp)({ projectId: 'demo-coach-' + Date.now() }));
    const scope = { organization_id: 'org', ecosystem_id: 'eco' };
    const call = (uid, action, data = {}) => (0, coaching_1.coachingAction)(db, uid, { ...scope, action, ...data });
    try {
        await db
            .doc('organizations/org')
            .set({ roles: ['eso'], ecosystem_ids: ['eco'], membership_tier: 'member' });
        for (const t of content_1.ORG_REQUIRED_AGREEMENTS)
            await db.doc('org_agreement_acceptances/org_eco_' + t).set({
                org_id: 'org',
                ecosystem_id: 'eco',
                agreement_type: t,
                version: content_1.AGREEMENT_VERSIONS[t],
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
        await strict_1.default.rejects(call('outside', 'list'));
        await strict_1.default.rejects(call('coach', 'connect'));
        await strict_1.default.rejects(call('admin', 'create', { name: 'A', coach_id: 'outside' }));
        const { id } = await call('admin', 'create', { name: 'Confidential', coach_id: 'coach' });
        const c = { case_id: id, revision: 1 };
        strict_1.default.equal((await call('other', 'list')).cases.length, 0);
        await strict_1.default.rejects(call('other', 'detail', c));
        await strict_1.default.rejects(call('coach', 'export'));
        const session = {
            ...c,
            date: '2026-12-15',
            minutes: 45,
            private_notes: 'Secret',
            summary: 'Safe summary',
            coach_actions: 'Private',
        };
        await call('coach', 'session', session);
        await strict_1.default.rejects(call('coach', 'session', session));
        const { token } = await call('admin', 'connect');
        const feed = (after = 0) => (0, coaching_1.coachingFeed)(db, 'org', 'eco', token, after);
        strict_1.default.equal((await feed()).sessions.length, 0);
        await strict_1.default.rejects(call('coach', 'session', { ...session, revision: 2, release: true }));
        await call('coach', 'session', { ...session, revision: 2, release: true, permission: true });
        const data = await feed();
        strict_1.default.equal(data.sessions.length, 1);
        strict_1.default.equal(data.sessions[0].summary, 'Safe summary');
        strict_1.default.doesNotMatch(JSON.stringify(data), /Secret|Private|Confidential|coach_actions/);
        strict_1.default.equal((await feed(data.next)).sessions.length, 0);
        await strict_1.default.rejects((0, coaching_1.coachingFeed)(db, 'org', 'elsewhere', token, 0));
        const archive = await call('admin', 'export');
        strict_1.default.equal(archive.sessions.length, 2);
        strict_1.default.equal(archive.sessions[0].private_notes, 'Secret');
        await call('coach', 'goal', { ...c, revision: 3, title: 'Test' });
        const goal = (await call('coach', 'detail', c)).goals[0];
        await call('coach', 'progress', { ...c, revision: 4, goal_id: goal.id, done: true });
        await call('admin', 'assign', { ...c, revision: 5, coach_id: 'other' });
        await strict_1.default.rejects(call('coach', 'detail', c));
        strict_1.default.ok((await call('other', 'detail', c)).goals[0].completed_at);
        await db.doc('partner_controls/org').set({ integration_paused: true });
        await strict_1.default.rejects(feed());
        await db.doc('partner_controls/org').set({ integration_paused: false });
        await call('admin', 'disconnect');
        await strict_1.default.rejects(feed());
        await db.doc('organizations/org').update({ membership_tier: 'referral_partner' });
        await strict_1.default.rejects(call('admin', 'list'));
        strict_1.default.equal((await call('admin', 'export')).cases.length, 1);
    }
    finally {
        await db.terminate();
    }
});
