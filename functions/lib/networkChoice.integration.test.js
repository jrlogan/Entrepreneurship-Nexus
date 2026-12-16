"use strict";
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
/**
 * A member of an organization that belongs to two networks: sent here by the
 * organization's website, signs in with its account, and chooses networks.
 *
 * Runs against the emulators: npm --prefix functions run test:emulator
 */
const node_test_1 = require("node:test");
const assert = __importStar(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_http_1 = require("node:http");
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const content_1 = require("./agreements/content");
const terms_1 = require("./consent/terms");
const BASE = 'http://127.0.0.1:55001/entrepreneurship-nexus-local/us-central1';
const AUTH = 'http://127.0.0.1:59099/identitytoolkit.googleapis.com/v1';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:58080';
if (!(0, app_1.getApps)().length)
    (0, app_1.initializeApp)({ projectId: 'entrepreneurship-nexus-local' });
const db = (0, firestore_1.getFirestore)();
const stamp = Date.now();
const ORG = `org_two_networks_${stamp}`;
const KEY = `test-key-two-networks-${stamp}`;
const CITY = `eco_city_${stamp}`;
const STATE = `eco_state_${stamp}`;
const PROVIDER = `oidc_${ORG}`;
const SOURCE = 'two_networks_crm';
const post = async (path, body, headers = {}) => {
    const res = await fetch(`${BASE}/${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => ({})) };
};
const sign = (ecosystemId) => Promise.all(content_1.ORG_REQUIRED_AGREEMENTS.map((type) => db.collection('org_agreement_acceptances').doc(`${ORG}_${ecosystemId}_${type}`).set({
    org_id: ORG, ecosystem_id: ecosystemId, agreement_type: type, version: content_1.AGREEMENT_VERSIONS[type],
    signed_by_uid: 'test', signed_at: new Date().toISOString(),
})));
/** Who the stand-in login server says is signing in. */
let identity = {};
let server;
const signIn = async () => {
    const res = await post('oidcExchangeToken', {
        provider_id: PROVIDER, code: 'code', code_verifier: 'verifier', redirect_uri: 'http://localhost:3000/sso/callback',
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const token = await (await fetch(`${AUTH}/accounts:signInWithCustomToken?key=fake-api-key`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: res.body.firebase_token, returnSecureToken: true }),
    })).json();
    const uid = JSON.parse(Buffer.from(token.idToken.split('.')[1], 'base64url').toString()).user_id;
    return { personId: res.body.nexus_id, uid, auth: { Authorization: `Bearer ${token.idToken}` } };
};
const push = async (id, email, acceptedAt, extra = {}) => {
    const terms = await (0, terms_1.buildConsentTerms)();
    return post('partnerUpsertPerson', {
        external_ref: { source: SOURCE, id }, ecosystem_id: CITY, eso_org_id: ORG,
        first_name: 'Member', last_name: `Number ${id}`, email,
        consent: { agreed: true, terms_hash: terms.terms_hash, directory_listing: true, share_details: false, ...(acceptedAt ? { accepted_at: acceptedAt } : {}) },
        ...extra,
    }, { 'X-Nexus-API-Key': KEY });
};
const statuses = (body) => Object.fromEntries(body.networks.map((n) => [n.id, n.status]));
const consent = async (over = {}) => ({
    agreed: true, terms_hash: (await (0, terms_1.buildConsentTerms)()).terms_hash, directory_listing: true, share_details: false, ...over,
});
const person = async (id) => (await db.collection('people').doc(id).get()).data();
const profile = async (id) => (await db.collection('network_profiles').doc(id).get()).data();
(0, node_test_1.before)(async () => {
    for (const [id, name] of [[CITY, 'City Network'], [STATE, 'State Network']]) {
        await db.collection('ecosystems').doc(id).set({ id, name, region: 'CT', hidden_from_signup: true });
    }
    await db.collection('organizations').doc(ORG).set({
        id: ORG, name: 'Two Networks Org', roles: ['eso'], ecosystem_ids: [CITY, STATE], managed_by_ids: [], status: 'active',
    });
    await db.collection('organizations').doc(ORG).collection('api_keys').doc('key').set({
        id: 'key', label: 'test', prefix: 'test', hash: (0, node_crypto_1.createHash)('sha256').update(KEY).digest('hex'),
        status: 'active', created_at: new Date().toISOString(),
    });
    await sign(CITY);
    await sign(STATE);
    server = (0, node_http_1.createServer)((req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(req.url?.startsWith('/token') ? { access_token: 'x' } : identity));
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', () => done()));
    const base = `http://127.0.0.1:${server.address().port}`;
    await db.collection('oidc_providers').doc(PROVIDER).set({
        id: PROVIDER, organization_id: ORG, ecosystem_id: CITY, display_name: 'Two Networks Org',
        authorization_endpoint: `${base}/authorize`, token_endpoint: `${base}/token`, userinfo_endpoint: `${base}/userinfo`,
        client_id: 'test', client_secret: '', scopes: ['openid'], ref_sources: { civi_contact_id: SOURCE }, status: 'active',
    });
});
(0, node_test_1.after)(() => new Promise((done) => server.close(() => done())));
(0, node_test_1.describe)('a new member signing in with the organization\'s account', () => {
    const email = `new-${stamp}@example.com`;
    (0, node_test_1.it)('is offered both networks, and joins neither until they agree', async () => {
        identity = { email, given_name: 'New', family_name: 'Member', drupal_uid: `n-${stamp}`, civi_contact_id: `n-${stamp}`, ventures: [{ id: `v-${stamp}`, name: `Venture ${stamp}` }] };
        const me = await signIn();
        const offer = await post('networkChoice', { action: 'offer' }, me.auth);
        assert.equal(offer.body.ask, true);
        assert.deepEqual(statuses(offer.body), { [CITY]: 'new', [STATE]: 'new' });
        const refused = await post('networkChoice', { action: 'choose', network_ids: [CITY, STATE] }, me.auth);
        assert.equal(refused.status, 400, 'no agreement, no membership');
        assert.equal((await post('networkChoice', { action: 'choose', network_ids: [], consent: await consent() }, me.auth)).status, 400);
        assert.equal((await db.collection('person_memberships').where('person_id', '==', me.personId).get()).size, 0);
    });
    (0, node_test_1.it)('joins both by default, venture included', async () => {
        const me = await signIn();
        const saved = await post('networkChoice', { action: 'choose', network_ids: [CITY, STATE], consent: await consent() }, me.auth);
        assert.equal(saved.status, 200, JSON.stringify(saved.body));
        const p = await person(me.personId);
        assert.deepEqual(p.ecosystem_ids, [CITY, STATE].sort());
        assert.deepEqual([...(await profile(me.personId)).directory_listed_ecosystems].sort(), [CITY, STATE].sort());
        const venture = await db.collection('organizations').doc(p.organization_id).get();
        assert.deepEqual([...venture.get('ecosystem_ids')].sort(), [CITY, STATE].sort());
        const again = await post('networkChoice', { action: 'offer' }, me.auth);
        assert.equal(again.body.ask, false, 'answered once, not asked again');
    });
});
(0, node_test_1.describe)('a member the website sent first', () => {
    const id = `w-${stamp}`;
    const email = `website-${stamp}@example.com`;
    const agreedAt = new Date(Date.now() - 86400000).toISOString();
    (0, node_test_1.it)('can open their own record on first sign-in, and is not asked to agree twice', async () => {
        const sent = await push(id, email, agreedAt);
        assert.equal(sent.status, 201, JSON.stringify(sent.body));
        identity = { email, given_name: 'Website', family_name: 'Member', drupal_uid: id, civi_contact_id: id };
        const me = await signIn();
        assert.equal(me.personId, sent.body.nexus_id, 'same person, no duplicate');
        assert.equal(me.uid, me.personId, 'the login matches the record, as the access rules require');
        const accepted = await db.collection('agreement_acceptances').where('auth_uid', '==', me.uid).get();
        assert.equal(accepted.size, 2, 'what they agreed to on the website is theirs');
        const offer = await post('networkChoice', { action: 'offer' }, me.auth);
        assert.deepEqual(statuses(offer.body), { [CITY]: 'joined', [STATE]: 'new' });
        assert.equal(offer.body.ask, true);
    });
    (0, node_test_1.it)('can opt out of the network the website sent them to', async () => {
        const me = await signIn();
        const saved = await post('networkChoice', { action: 'choose', network_ids: [STATE], consent: await consent() }, me.auth);
        assert.deepEqual(saved.body, { ok: true, joined: [STATE], left: [CITY] });
        const p = await person(me.personId);
        assert.equal(p.ecosystem_id, STATE);
        assert.deepEqual(p.ecosystem_ids, [STATE]);
        assert.deepEqual((await profile(me.personId)).withdrawn_ecosystems, [CITY]);
    });
    (0, node_test_1.it)('stays out when the website syncs the same answers again', async () => {
        for (const at of [agreedAt, undefined]) {
            const res = await push(id, email, at);
            assert.equal(res.status, 200, JSON.stringify(res.body));
            assert.equal(res.body.consent.withdrawn, true);
            assert.equal(res.body.consent.directory_listed, false);
            assert.equal(res.body.consent_notice_sent, false);
        }
        assert.deepEqual((await person((await signIn()).personId)).ecosystem_ids, [STATE]);
    });
    (0, node_test_1.it)('can still sign in, and is not asked again', async () => {
        const me = await signIn();
        const offer = await post('networkChoice', { action: 'offer' }, me.auth);
        assert.deepEqual(statuses(offer.body), { [CITY]: 'left', [STATE]: 'joined' });
        assert.equal(offer.body.ask, false);
    });
    (0, node_test_1.it)('can come back, from the website or from here', async () => {
        const fresh = await push(id, email, new Date().toISOString());
        assert.equal(fresh.body.consent.withdrawn, undefined, 'they agreed again after leaving');
        const me = await signIn();
        const left = await post('networkChoice', { action: 'choose', network_ids: [STATE] }, me.auth);
        assert.equal(left.status, 200, 'leaving needs no agreement');
        const back = await post('networkChoice', { action: 'choose', network_ids: [CITY, STATE], consent: await consent() }, me.auth);
        assert.deepEqual(back.body.left, []);
        assert.deepEqual((await person(me.personId)).ecosystem_ids, [CITY, STATE].sort());
    });
});
(0, node_test_1.describe)('who is offered what', () => {
    (0, node_test_1.it)('needs a signed-in person', async () => {
        assert.equal((await post('networkChoice', { action: 'offer' })).status, 401);
    });
    (0, node_test_1.it)('refuses a network that was not offered', async () => {
        const me = await signIn();
        const res = await post('networkChoice', { action: 'choose', network_ids: [CITY, 'eco_new_haven'], consent: await consent() }, me.auth);
        assert.equal(res.status, 400);
    });
    (0, node_test_1.it)('never applies to staff', async () => {
        const me = await signIn();
        const ref = db.collection('people').doc(me.personId);
        await ref.update({ system_role: 'eso_staff' });
        const res = await post('networkChoice', { action: 'choose', network_ids: [CITY], consent: await consent() }, me.auth);
        assert.deepEqual(res.body, { ok: true, ask: false, networks: [] });
        await ref.update({ system_role: 'entrepreneur' });
    });
});
