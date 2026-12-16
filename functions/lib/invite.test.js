"use strict";
/**
 * Integration tests for the invite flow:
 *   createInvite → getInviteSummary → acceptInvite
 *
 * Prerequisites: Firebase emulator must be running.
 *   npm run firebase:emulators
 *
 * Run with:
 *   npx tsx --test functions/src/invite.test.ts
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const content_1 = require("./agreements/content");
const node_test_1 = require("node:test");
const assert = __importStar(require("node:assert/strict"));
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const auth_1 = require("firebase-admin/auth");
// ---------------------------------------------------------------------------
// Config — matches firebase.json emulator ports
// ---------------------------------------------------------------------------
const FUNCTIONS_BASE = 'http://127.0.0.1:55001/entrepreneurship-nexus-local/us-central1';
const FIRESTORE_HOST = '127.0.0.1:58080';
const AUTH_HOST = '127.0.0.1:59099';
const PROJECT_ID = 'entrepreneurship-nexus-local';
process.env.FIRESTORE_EMULATOR_HOST = FIRESTORE_HOST;
process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_HOST;
if (!(0, app_1.getApps)().length) {
    (0, app_1.initializeApp)({ projectId: PROJECT_ID });
}
const db = (0, firestore_1.getFirestore)();
const auth = (0, auth_1.getAuth)();
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const post = async (path, body, bearerToken) => {
    const headers = { 'Content-Type': 'application/json' };
    if (bearerToken)
        headers['Authorization'] = `Bearer ${bearerToken}`;
    const res = await fetch(`${FUNCTIONS_BASE}/${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
    });
    const json = await res.json();
    return { status: res.status, body: json };
};
/** Create a real Firebase Auth user in the emulator and return their ID token. */
const createTestUser = async (email, displayName) => {
    const user = await auth.createUser({ email, displayName: displayName || email.split('@')[0] });
    // Mint a custom token and exchange it for an ID token via the emulator REST API
    const customToken = await auth.createCustomToken(user.uid);
    const res = await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=fake-api-key`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    });
    const data = await res.json();
    return { uid: user.uid, idToken: data.idToken };
};
/** Seed an admin user in Firestore so createInvite can verify permissions. */
const seedAdminPerson = async (uid, email) => {
    await db.collection('person_memberships').doc(uid).set({
        person_id: uid, ecosystem_id: ECO_ID, status: 'active', system_role: 'platform_admin',
    });
    await db.collection('people').doc(uid).set({
        id: uid,
        auth_uid: uid,
        email,
        first_name: 'Admin',
        last_name: 'User',
        system_role: 'platform_admin',
        ecosystem_id: ECO_ID,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
    });
};
const getInviteByEmail = async (email) => {
    const snap = await db.collection('invites').where('email', '==', email).limit(1).get();
    return snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
};
const ECO_ID = 'eco_new_haven';
const ORG_ID = 'org_makehaven';
// ---------------------------------------------------------------------------
// Seed emulator before tests
// ---------------------------------------------------------------------------
(0, node_test_1.before)(async () => {
    const { status, body } = await post('seedLocalReferenceData', {});
    assert.equal(status, 200, `Seed failed: ${JSON.stringify(body)}`);
});
// ---------------------------------------------------------------------------
// getInviteSummary
// ---------------------------------------------------------------------------
(0, node_test_1.describe)('getInviteSummary', () => {
    (0, node_test_1.it)('returns 400 when token is missing', async () => {
        const { status, body } = await post('getInviteSummary', {});
        assert.equal(status, 400);
        assert.ok(body.error);
    });
    (0, node_test_1.it)('returns 404 for unknown token', async () => {
        const { status, body } = await post('getInviteSummary', { token: 'totally-invalid-token-xyz' });
        assert.equal(status, 404);
    });
    (0, node_test_1.it)('returns 410 with reason=expired for an expired invite', async () => {
        // Write a fake expired invite directly to Firestore
        const inviteRef = db.collection('invites').doc();
        await inviteRef.set({
            id: inviteRef.id,
            email: `expired-invite-${Date.now()}@example.com`,
            invited_role: 'eso_admin',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
            status: 'pending',
            token_hash: 'deadbeef-expired-hash',
            token_suffix: 'xxxx',
            expires_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // expired yesterday
            invited_by_person_id: 'test-admin',
            created_at: new Date().toISOString(),
        });
        // Use the token suffix approach won't work for integration — use a direct DB approach
        // instead by writing a known plaintext token (backward-compat path still in findInviteByToken)
        const plainToken = `test-expired-${Date.now()}`;
        const inviteRef2 = db.collection('invites').doc();
        await inviteRef2.set({
            id: inviteRef2.id,
            email: `expired2-${Date.now()}@example.com`,
            invited_role: 'eso_staff',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
            status: 'pending',
            token: plainToken,
            expires_at: new Date(Date.now() - 1000).toISOString(), // just expired
            invited_by_person_id: 'test-admin',
            created_at: new Date().toISOString(),
        });
        const { status, body } = await post('getInviteSummary', { token: plainToken });
        assert.equal(status, 410, `Expected 410 but got ${status}: ${JSON.stringify(body)}`);
        assert.equal(body.reason, 'expired', `Expected reason=expired, got: ${JSON.stringify(body)}`);
    });
    (0, node_test_1.it)('returns 410 with reason=already_accepted for a used invite', async () => {
        const plainToken = `test-accepted-${Date.now()}`;
        const inviteRef = db.collection('invites').doc();
        await inviteRef.set({
            id: inviteRef.id,
            email: `accepted-${Date.now()}@example.com`,
            invited_role: 'eso_admin',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
            status: 'accepted',
            token: plainToken,
            expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString(),
            invited_by_person_id: 'test-admin',
            created_at: new Date().toISOString(),
        });
        const { status, body } = await post('getInviteSummary', { token: plainToken });
        assert.equal(status, 410);
        assert.equal(body.reason, 'already_accepted', `Expected reason=already_accepted, got: ${JSON.stringify(body)}`);
    });
    (0, node_test_1.it)('returns 410 with reason=revoked for a revoked invite', async () => {
        const plainToken = `test-revoked-${Date.now()}`;
        const inviteRef = db.collection('invites').doc();
        await inviteRef.set({
            id: inviteRef.id,
            email: `revoked-${Date.now()}@example.com`,
            invited_role: 'eso_coach',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
            status: 'revoked',
            token: plainToken,
            expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString(),
            invited_by_person_id: 'test-admin',
            created_at: new Date().toISOString(),
        });
        const { status, body } = await post('getInviteSummary', { token: plainToken });
        assert.equal(status, 410);
        assert.equal(body.reason, 'revoked');
    });
    (0, node_test_1.it)('returns full invite summary for a valid pending invite', async () => {
        const email = `valid-summary-${Date.now()}@example.com`;
        const plainToken = `test-valid-${Date.now()}`;
        const inviteRef = db.collection('invites').doc();
        await inviteRef.set({
            id: inviteRef.id,
            email,
            invited_role: 'eso_admin',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
            status: 'pending',
            token: plainToken,
            expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString(),
            invited_by_person_id: 'test-admin',
            created_at: new Date().toISOString(),
        });
        const { status, body } = await post('getInviteSummary', { token: plainToken });
        assert.equal(status, 200);
        assert.equal(body.email, email);
        assert.equal(body.invited_role, 'eso_admin');
        assert.equal(body.organization_id, ORG_ID);
        assert.equal(body.ecosystem_id, ECO_ID);
    });
});
// ---------------------------------------------------------------------------
// acceptInvite
// ---------------------------------------------------------------------------
(0, node_test_1.describe)('acceptInvite', () => {
    (0, node_test_1.it)('returns 401 when called without auth token', async () => {
        const { status } = await post('acceptInvite', { token: 'sometoken' });
        assert.equal(status, 401);
    });
    (0, node_test_1.it)('returns 400 when invite token is missing', async () => {
        const { uid, idToken } = await createTestUser(`notoken-${Date.now()}@example.com`);
        void uid;
        const { status, body } = await post('acceptInvite', {}, idToken);
        assert.equal(status, 400);
        assert.ok(body.error);
    });
    (0, node_test_1.it)('returns 404 for an unknown invite token', async () => {
        const { uid, idToken } = await createTestUser(`unknown-${Date.now()}@example.com`);
        await seedAdminPerson(uid, `unknown-${Date.now()}@example.com`);
        const { status } = await post('acceptInvite', { token: 'no-such-token' }, idToken);
        assert.equal(status, 404);
    });
    (0, node_test_1.it)('returns 403 when authenticated email does not match invite email', async () => {
        const inviteEmail = `invited-${Date.now()}@example.com`;
        const wrongEmail = `wronguser-${Date.now()}@example.com`;
        const plainToken = `mismatch-${Date.now()}`;
        await db.collection('invites').add({
            email: inviteEmail,
            invited_role: 'eso_admin',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
            status: 'pending',
            token: plainToken,
            expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString(),
            invited_by_person_id: 'test-admin',
            created_at: new Date().toISOString(),
        });
        const { idToken } = await createTestUser(wrongEmail);
        const { status, body } = await post('acceptInvite', { token: plainToken }, idToken);
        assert.equal(status, 403, `Expected 403 but got ${status}: ${JSON.stringify(body)}`);
        assert.match(String(body.error), /email/i);
    });
    (0, node_test_1.it)('returns 410 with reason=expired when accepting an expired invite', async () => {
        const email = `exp-accept-${Date.now()}@example.com`;
        const plainToken = `exp-accept-tok-${Date.now()}`;
        await db.collection('invites').add({
            email,
            invited_role: 'eso_staff',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
            status: 'pending',
            token: plainToken,
            expires_at: new Date(Date.now() - 1000).toISOString(), // already expired
            invited_by_person_id: 'test-admin',
            created_at: new Date().toISOString(),
        });
        const { idToken } = await createTestUser(email);
        const { status, body } = await post('acceptInvite', { token: plainToken }, idToken);
        assert.equal(status, 410);
        assert.equal(body.reason, 'expired');
    });
    (0, node_test_1.it)('returns 410 with reason=already_accepted when accepting a used invite', async () => {
        const email = `already-acc-${Date.now()}@example.com`;
        const plainToken = `already-acc-tok-${Date.now()}`;
        await db.collection('invites').add({
            email,
            invited_role: 'eso_admin',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
            status: 'accepted',
            token: plainToken,
            expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString(),
            invited_by_person_id: 'test-admin',
            created_at: new Date().toISOString(),
        });
        const { idToken } = await createTestUser(email);
        const { status, body } = await post('acceptInvite', { token: plainToken }, idToken);
        assert.equal(status, 410);
        assert.equal(body.reason, 'already_accepted');
    });
    (0, node_test_1.it)('accepts a valid invite, sets person role and marks invite accepted', async () => {
        const email = `new-eso-${Date.now()}@example.com`;
        const plainToken = `accept-ok-${Date.now()}`;
        const inviteRef = db.collection('invites').doc();
        await inviteRef.set({
            id: inviteRef.id,
            email,
            invited_role: 'eso_admin',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
            status: 'pending',
            token: plainToken,
            expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString(),
            invited_by_person_id: 'test-admin',
            created_at: new Date().toISOString(),
        });
        const { uid, idToken } = await createTestUser(email, 'New ESO User');
        // completeSelfSignup must run first so a person record exists
        const signupRes = await post('completeSelfSignup', {
            ecosystem_id: ECO_ID,
            first_name: 'New',
            last_name: 'User',
        }, idToken);
        assert.equal(signupRes.status, 200, `completeSelfSignup failed: ${JSON.stringify(signupRes.body)}`);
        const { status, body } = await post('acceptInvite', { token: plainToken }, idToken);
        assert.equal(status, 200, `acceptInvite failed: ${JSON.stringify(body)}`);
        assert.equal(body.ok, true);
        // Invite should be marked accepted
        const inviteDoc = await inviteRef.get();
        assert.equal(inviteDoc.data()?.status, 'accepted');
        // Person should have the invited role
        const personSnap = await db.collection('people').where('auth_uid', '==', uid).limit(1).get();
        assert.ok(!personSnap.empty, 'Person record should exist');
        assert.equal(personSnap.docs[0].data().system_role, 'eso_admin');
        // Membership should exist with correct role
        const membershipSnap = await db.collection('person_memberships')
            .where('person_id', '==', personSnap.docs[0].id)
            .where('ecosystem_id', '==', ECO_ID)
            .get();
        assert.ok(!membershipSnap.empty, 'Membership should exist');
        const membership = membershipSnap.docs.find(d => d.data().system_role === 'eso_admin');
        assert.ok(membership, 'Membership with eso_admin role should exist');
    });
});
// ---------------------------------------------------------------------------
// createInvite — duplicate check respects expiry
// ---------------------------------------------------------------------------
(0, node_test_1.describe)('createInvite duplicate check', () => {
    let adminToken;
    let adminUid;
    (0, node_test_1.before)(async () => {
        const result = await createTestUser(`inv-admin-${Date.now()}@example.com`);
        adminUid = result.uid;
        adminToken = result.idToken;
        await seedAdminPerson(adminUid, `inv-admin-${Date.now()}@example.com`);
    });
    (0, node_test_1.it)('blocks creating a duplicate invite when an active pending one exists', async () => {
        const email = `dup-block-${Date.now()}@example.com`;
        // Create first invite
        const first = await post('createInvite', {
            email,
            invited_role: 'eso_admin',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
        }, adminToken);
        assert.equal(first.status, 200, `First invite failed: ${JSON.stringify(first.body)}`);
        // Try to create a duplicate — should get 409
        const second = await post('createInvite', {
            email,
            invited_role: 'eso_admin',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
        }, adminToken);
        assert.equal(second.status, 409, `Expected 409 duplicate, got ${second.status}: ${JSON.stringify(second.body)}`);
        assert.ok(second.body.invite_id, 'Should return the existing invite_id');
    });
    (0, node_test_1.it)('allows re-inviting when the existing pending invite is expired', async () => {
        const email = `dup-expired-${Date.now()}@example.com`;
        // Directly write an expired pending invite
        const expiredRef = db.collection('invites').doc();
        await expiredRef.set({
            id: expiredRef.id,
            email,
            invited_role: 'eso_admin',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
            status: 'pending',
            token: `expired-dup-${Date.now()}`,
            expires_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // expired yesterday
            invited_by_person_id: adminUid,
            created_at: new Date().toISOString(),
        });
        // Now try to create a new invite for the same email — should succeed
        const fresh = await post('createInvite', {
            email,
            invited_role: 'eso_admin',
            organization_id: ORG_ID,
            ecosystem_id: ECO_ID,
        }, adminToken);
        assert.equal(fresh.status, 200, `Expected new invite to succeed, got ${fresh.status}: ${JSON.stringify(fresh.body)}`);
        // Old expired invite should now be marked expired
        const oldDoc = await expiredRef.get();
        assert.equal(oldDoc.data()?.status, 'expired', 'Old invite should be marked expired');
    });
});
(0, node_test_1.describe)('two-coach pilot', () => {
    (0, node_test_1.it)('keeps cases private through invite acceptance, reassignment and closure', async () => {
        const stamp = Date.now();
        const org = 'pilot_coaches_' + stamp;
        const scope = { organization_id: org, ecosystem_id: ECO_ID };
        const email = 'pilot-admin-' + stamp + '@example.org';
        const admin = await createTestUser(email);
        await seedAdminPerson(admin.uid, email);
        await db.doc('people/' + admin.uid).update({ organization_id: org });
        await db.doc('organizations/' + org).set({
            id: org, name: 'Synthetic pilot', roles: ['eso'], ecosystem_ids: [ECO_ID], membership_tier: 'member',
        });
        for (const type of content_1.ORG_REQUIRED_AGREEMENTS) {
            await db.doc('org_agreement_acceptances/' + org + '_' + ECO_ID + '_' + type).set({
                org_id: org, ecosystem_id: ECO_ID, agreement_type: type, version: content_1.AGREEMENT_VERSIONS[type],
            });
        }
        const join = async (label) => {
            const address = 'pilot-' + stamp + label + '@example.org';
            const invited = await post('createInvite', { ...scope, email: address, invited_role: 'eso_coach' }, admin.idToken);
            assert.equal(invited.status, 200);
            const token = new URL(String(invited.body.invite_url)).searchParams.get('invite');
            const user = await createTestUser(address, 'Coach ' + label);
            assert.equal((await post('acceptInvite', { token }, user.idToken)).status, 200);
            return user;
        };
        const a = await join('A');
        const b = await join('B');
        const call = (user, action, args = {}) => post('coachingWorkspace', { ...scope, action, ...args }, user.idToken);
        const opened = await call(a, 'create', { name: 'Synthetic workshop' });
        assert.equal(opened.status, 200);
        const item = { case_id: opened.body.id };
        assert.equal((await call(a, 'session', { ...item, revision: 1, date: '2026-12-01', minutes: 35,
            private_notes: 'Synthetic private marker', next_date: '2026-12-08' })).status, 200);
        assert.deepEqual((await call(b, 'list')).body.cases, []);
        assert.equal((await call(b, 'detail', item)).status, 403);
        for (const action of ['connect', 'export', 'assign']) {
            assert.equal((await call(a, action, { ...item, revision: 2, coach_id: b.uid })).status, 403);
        }
        assert.equal((await call(admin, 'assign', { ...item, revision: 2, coach_id: b.uid })).status, 200);
        assert.equal((await call(a, 'detail', item)).status, 403);
        assert.equal((await call(a, 'goal', { ...item, revision: 3, title: 'Old assignment' })).status, 403);
        assert.match(JSON.stringify((await call(b, 'detail', item)).body), /Synthetic private marker/);
        assert.equal((await call(b, 'close', { ...item, revision: 3, closed: true })).status, 200);
        assert.equal((await call(b, 'goal', { ...item, revision: 4, title: 'Closed' })).status, 400);
        const archive = await call(admin, 'export');
        assert.equal(archive.status, 200);
        assert.match(JSON.stringify(archive.body), /Synthetic private marker/);
        assert.equal((await call(admin, 'list')).body.connected, false);
    });
});
(0, node_test_1.describe)('before sign-in: networks and partner sign-in buttons', () => {
    (0, node_test_1.it)('lists networks by current name, follows a rename, and leaves out hidden ones', async () => {
        const id = `eco_signup_${Date.now()}`;
        const ref = db.collection('ecosystems').doc(id);
        const listed = async () => {
            const { status, body } = await post('listSignupNetworks', {});
            assert.equal(status, 200);
            return body.networks.find((n) => n.id === id);
        };
        try {
            await ref.set({ id, name: 'First Name', region: 'Connecticut', settings: { feature_flags: { reports: true } } });
            assert.deepEqual(await listed(), { id, name: 'First Name', region: 'Connecticut' });
            await ref.update({ name: 'Second Name' });
            assert.equal((await listed())?.name, 'Second Name');
            await ref.update({ hidden_from_signup: true });
            assert.equal(await listed(), undefined);
        }
        finally {
            await ref.delete();
        }
    });
    (0, node_test_1.it)('returns active providers of every network when none is named, and never a client secret', async () => {
        const run = Date.now();
        const provider = (id, ecosystem_id, status) => db.collection('oidc_providers').doc(id).set({
            id, ecosystem_id, status, organization_id: ORG_ID, display_name: id, authorization_endpoint: 'https://example.com/authorize',
            client_id: 'public-id', client_secret: 'never-return-this', scopes: ['openid'],
        });
        const ids = [`oidc_a_${run}`, `oidc_b_${run}`, `oidc_off_${run}`];
        const load = async (query) => {
            const res = await fetch(`${FUNCTIONS_BASE}/oidcGetProviders${query}`);
            const raw = await res.text();
            assert.equal(res.status, 200);
            assert.ok(!raw.includes('never-return-this'));
            return JSON.parse(raw).providers.map((p) => p.provider_id).filter((id) => ids.includes(id)).sort();
        };
        try {
            await provider(ids[0], 'eco_one', 'active');
            await provider(ids[1], 'eco_two', 'active');
            await provider(ids[2], 'eco_one', 'disabled');
            assert.deepEqual(await load(''), [ids[0], ids[1]]);
            assert.deepEqual(await load('?ecosystem_id=eco_one'), [ids[0]]);
        }
        finally {
            await Promise.all(ids.map((id) => db.collection('oidc_providers').doc(id).delete()));
        }
    });
});
