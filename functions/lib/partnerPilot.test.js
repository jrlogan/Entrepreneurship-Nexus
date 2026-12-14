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
const trust_1 = require("./trust");
/**
 * Integration tests for the pilot additions to the Partner API: consent
 * collected in a partner's own form, the hosted consent link, referrals and
 * activity from partner systems, and the isolation between partners' own
 * record IDs.
 *
 * Runs against the emulators (firestore + functions), like partnerApi.test.ts:
 *   npm --prefix functions run test:emulator
 */
const outreach_1 = require("./outreach");
const node_test_1 = require("node:test");
const assert = __importStar(require("node:assert/strict"));
const crypto_1 = require("crypto");
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const content_1 = require("./agreements/content");
const FUNCTIONS_BASE = 'http://127.0.0.1:55001/entrepreneurship-nexus-local/us-central1';
const PROJECT_ID = 'entrepreneurship-nexus-local';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:58080';
if (!(0, app_1.getApps)().length)
    (0, app_1.initializeApp)({ projectId: PROJECT_ID });
const db = (0, firestore_1.getFirestore)();
const ECO_ID = 'eco_new_haven';
const ORG_A = 'org_makehaven';
const KEY_A = 'test-api-key-abc123'; // seeded by seedLocalReferenceData
const ORG_B = 'org_pilot_partner_b';
const KEY_B = 'test-api-key-pilot-partner-b'; // created below
const call = async (method, path, body, apiKey, query) => {
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey)
        headers['X-Nexus-API-Key'] = apiKey;
    const qs = query ? `?${new URLSearchParams(query).toString()}` : '';
    const res = await fetch(`${FUNCTIONS_BASE}/${path}${qs}`, {
        method,
        headers,
        body: method === 'POST' ? JSON.stringify(body || {}) : undefined,
        redirect: 'manual',
    });
    const text = await res.text();
    let json = {};
    try {
        json = JSON.parse(text);
    }
    catch { /* redirects and HTML */ }
    return { status: res.status, body: json, headers: res.headers };
};
const seed = async () => {
    const { status } = await call('POST', 'seedLocalReferenceData', {});
    assert.equal(status, 200);
    await db.collection('organizations').doc(ORG_B).set({
        id: ORG_B,
        name: 'Pilot Partner B',
        roles: ['eso'],
        ecosystem_ids: [ECO_ID],
        managed_by_ids: [],
        url: 'https://partner-b.example.org',
    });
    await db.collection('organizations').doc(ORG_B).collection('api_keys').doc('key_b').set({
        id: 'key_b',
        label: 'test',
        prefix: 'sk_live_test',
        hash: (0, crypto_1.createHash)('sha256').update(KEY_B).digest('hex'),
        status: 'active',
        created_at: new Date().toISOString(),
    });
};
const pushPerson = (apiKey, orgId, id, email, extra = {}) => call('POST', 'partnerUpsertPerson', {
    external_ref: { source: 'crm', id },
    ecosystem_id: ECO_ID,
    eso_org_id: orgId,
    first_name: 'Pilot',
    last_name: `Person ${id}`,
    email,
    ...extra,
}, apiKey);
(0, node_test_1.describe)('consent collected in a partner\'s own form', () => {
    (0, node_test_1.before)(seed);
    (0, node_test_1.it)('getConsentTerms is public and returns the terms and hash', async () => {
        const { status, body } = await call('GET', 'getConsentTerms');
        assert.equal(status, 200);
        assert.match(body.terms_hash, /^[0-9a-f]{64}$/);
        assert.equal(body.choices.directory_listing.default, true);
    });
    (0, node_test_1.it)('records consent sent with the person, against the current terms', async () => {
        const terms = (await call('GET', 'getConsentTerms')).body;
        const { status, body } = await pushPerson(KEY_A, ORG_A, 'consent-1', 'consent1@example.com', {
            consent: { agreed: true, terms_hash: terms.terms_hash, directory_listing: true, share_details: false },
        });
        assert.equal(status, 201, JSON.stringify(body));
        assert.deepEqual(body.consent, { terms_accepted: true, directory_listed: true, shares_details: false });
        const profile = (await db.collection('network_profiles').doc(body.nexus_id).get()).data();
        assert.deepEqual(profile.directory_listed_ecosystems, [ECO_ID]);
        assert.deepEqual(profile.detail_sharing_ecosystems, []);
        const acceptance = await db.collection('agreement_acceptances')
            .where('person_id', '==', body.nexus_id).where('agreement_type', '==', 'federation_compact').get();
        assert.equal(acceptance.size, 1);
        assert.equal(acceptance.docs[0].get('accepted_via'), 'partner_form');
        assert.equal(acceptance.docs[0].get('attested_by_org_id'), ORG_A);
    });
    (0, node_test_1.it)('records nothing against outdated terms, but the push goes through and the founder is asked', async () => {
        const terms = (await call('GET', 'getConsentTerms')).body;
        const { status, body } = await pushPerson(KEY_A, ORG_A, 'consent-2', 'consent2@example.com', {
            consent: { agreed: true, terms_hash: 'f'.repeat(64), directory_listing: true },
        });
        assert.equal(status, 201, JSON.stringify(body));
        assert.equal(body.consent_terms_outdated, true);
        assert.equal(body.current_terms_hash, terms.terms_hash);
        assert.deepEqual(body.consent, { terms_accepted: false, directory_listed: false, shares_details: false });
        const profile = (await db.collection('network_profiles').doc(body.nexus_id).get()).data();
        assert.deepEqual(profile.directory_listed_ecosystems, [], 'a stale hash never records a choice');
        assert.ok(profile.consent_notices, 'the founder is asked directly with the current terms');
        // Consent already on file stands when a partner re-sends its stored (now stale) answers.
        const again = await pushPerson(KEY_A, ORG_A, 'consent-1', 'consent1@example.com', {
            consent: { agreed: true, terms_hash: 'f'.repeat(64), directory_listing: false },
        });
        assert.equal(again.status, 200, JSON.stringify(again.body));
        assert.equal(again.body.consent_terms_outdated, true);
        assert.deepEqual(again.body.consent, { terms_accepted: true, directory_listed: true, shares_details: false });
    });
    (0, node_test_1.it)('still refuses consent the founder did not give', async () => {
        const terms = (await call('GET', 'getConsentTerms')).body;
        const { status, body } = await pushPerson(KEY_A, ORG_A, 'consent-2b', 'consent2b@example.com', {
            consent: { agreed: false, terms_hash: terms.terms_hash },
        });
        assert.equal(status, 400);
        assert.equal(body.reason, 'not_agreed');
    });
    (0, node_test_1.it)('a person pushed without consent starts with everything off — and is told', async () => {
        const { body } = await pushPerson(KEY_A, ORG_A, 'consent-3', 'consent3@example.com');
        assert.deepEqual(body.consent, { terms_accepted: false, directory_listed: false, shares_details: false });
        // The emulator has no Postmark, so delivery is false, but the notice was
        // attempted: a consent link exists and the attempt is recorded.
        assert.equal(body.consent_notice_sent, false);
        const profile = (await db.collection('network_profiles').doc(body.nexus_id).get()).data();
        assert.ok(profile.consent_notices[`${ECO_ID}__${ORG_A}`]);
        const tokens = await db.collection('consent_tokens').where('person_id', '==', body.nexus_id).get();
        assert.equal(tokens.size, 1);
    });
    (0, node_test_1.it)('does not nag: the same partner re-pushing sends nothing more', async () => {
        const { body } = await pushPerson(KEY_A, ORG_A, 'consent-3', 'consent3@example.com');
        const tokens = await db.collection('consent_tokens').where('person_id', '==', body.nexus_id).get();
        assert.equal(tokens.size, 1);
    });
    (0, node_test_1.it)('a second partner linking them sends one more notice, naming that partner', async () => {
        const { body } = await pushPerson(KEY_B, ORG_B, 'b-3', 'consent3@example.com');
        assert.equal(body.action, 'linked');
        const tokens = await db.collection('consent_tokens').where('person_id', '==', body.nexus_id).get();
        assert.equal(tokens.size, 2);
        assert.ok(tokens.docs.some((t) => t.get('referring_eso_id') === ORG_B));
    });
    (0, node_test_1.it)('once they have answered, no partner triggers another notice', async () => {
        const terms = (await call('GET', 'getConsentTerms')).body;
        const { body } = await pushPerson(KEY_A, ORG_A, 'consent-4', 'consent4@example.com', {
            consent: { agreed: true, terms_hash: terms.terms_hash },
        });
        assert.equal(body.consent_notice_sent, false);
        await pushPerson(KEY_B, ORG_B, 'b-4', 'consent4@example.com');
        const tokens = await db.collection('consent_tokens').where('person_id', '==', body.nexus_id).get();
        assert.equal(tokens.size, 0);
    });
});
(0, node_test_1.describe)('the hosted consent link', () => {
    (0, node_test_1.before)(seed);
    let token = '';
    (0, node_test_1.it)('a partner can create a link only for someone it pushed, returning to its own site', async () => {
        await pushPerson(KEY_A, ORG_A, 'link-1', 'link1@example.com');
        const bad = await call('POST', 'partnerCreateConsentLink', {
            ecosystem_id: ECO_ID, external_ref: { source: 'crm', id: 'link-1' }, return_url: 'https://evil.example/',
        }, KEY_A);
        assert.equal(bad.status, 400, 'return_url off the partner site must be refused');
        const otherOrg = await call('POST', 'partnerCreateConsentLink', {
            ecosystem_id: ECO_ID, external_ref: { source: 'crm', id: 'link-1' },
        }, KEY_B);
        assert.equal(otherOrg.status, 404, "partner B must not resolve partner A's record ID");
        const { status, body } = await call('POST', 'partnerCreateConsentLink', {
            ecosystem_id: ECO_ID, external_ref: { source: 'crm', id: 'link-1' },
        }, KEY_A);
        assert.equal(status, 201, JSON.stringify(body));
        token = new URL(body.consent_url).searchParams.get('token') || '';
        assert.match(token, /^[0-9a-f]{64}$/);
    });
    (0, node_test_1.it)('a GET on consentAccept records nothing — it redirects to the page', async () => {
        const { status, headers } = await call('GET', 'consentAccept', undefined, undefined, { token });
        assert.equal(status, 302);
        assert.ok((headers.get('location') || '').includes(`/consent?token=${token}`));
        const session = await call('POST', 'getConsentSession', { token });
        assert.equal(session.status, 200, 'the link must still be unused');
        assert.equal(session.body.requested_by, 'MakeHaven');
    });
    (0, node_test_1.it)('the page records the founder\'s choices once', async () => {
        const terms = (await call('GET', 'getConsentTerms')).body;
        const first = await call('POST', 'consentAccept', {
            token, consent: { agreed: true, terms_hash: terms.terms_hash, directory_listing: false, share_details: true },
        });
        assert.equal(first.status, 200, JSON.stringify(first.body));
        assert.equal(first.body.shares_details, true);
        const again = await call('POST', 'consentAccept', {
            token, consent: { agreed: true, terms_hash: terms.terms_hash },
        });
        assert.equal(again.status, 409);
    });
});
(0, node_test_1.describe)('referrals between partners', () => {
    (0, node_test_1.before)(seed);
    let referralId = '';
    (0, node_test_1.it)('requires the entrepreneur to have agreed', async () => {
        await pushPerson(KEY_A, ORG_A, 'ref-1', 'ref1@example.com');
        const { status, body } = await call('POST', 'partnerCreateReferral', {
            ecosystem_id: ECO_ID, person_external_ref: { source: 'crm', id: 'ref-1' },
            receiving_org_id: ORG_B, notes: 'Needs patent help',
        }, KEY_A);
        assert.equal(status, 400);
        assert.equal(body.reason, 'entrepreneur_not_agreed');
    });
    (0, node_test_1.it)('creates a referral, idempotently on the partner\'s own ID', async () => {
        const payload = {
            ecosystem_id: ECO_ID, person_external_ref: { source: 'crm', id: 'ref-1' },
            receiving_org_id: ORG_B, notes: 'Needs patent help', entrepreneur_agreed: true,
            referral_external_ref: { source: 'crm', id: 'r-77' },
        };
        const first = await call('POST', 'partnerCreateReferral', payload, KEY_A);
        assert.equal(first.status, 201, JSON.stringify(first.body));
        referralId = first.body.referral_id;
        const second = await call('POST', 'partnerCreateReferral', payload, KEY_A);
        assert.equal(second.body.referral_id, referralId);
        assert.equal(second.body.action, 'existing');
    });
    (0, node_test_1.it)('the receiver sees it, with the intro — the entrepreneur\'s email waits until they accept', async () => {
        const { status, body } = await call('GET', 'partnerListReferrals', undefined, KEY_B, {
            ecosystem_id: ECO_ID, direction: 'incoming', status: 'pending',
        });
        assert.equal(status, 200);
        const row = body.referrals.find((r) => r.referral_id === referralId);
        assert.ok(row);
        assert.equal(row.notes, 'Needs patent help');
        assert.equal(row.entrepreneur.first_name, 'Pilot');
        assert.equal(row.entrepreneur.email, undefined, 'no contact details before accepting');
        assert.equal(row.entrepreneur.your_external_ref, null, "partner B never sees partner A's record ID");
        const outgoing = await call('GET', 'partnerListReferrals', undefined, KEY_A, { ecosystem_id: ECO_ID, direction: 'outgoing' });
        const sent = outgoing.body.referrals.find((r) => r.referral_id === referralId);
        assert.equal(sent.entrepreneur.email, 'ref1@example.com', 'the referring partner already has it');
    });
    (0, node_test_1.it)('only the receiver can answer, following the lifecycle', async () => {
        const byReferrer = await call('POST', 'partnerUpdateReferral', { referral_id: referralId, status: 'accepted' }, KEY_A);
        assert.equal(byReferrer.status, 404);
        const skip = await call('POST', 'partnerUpdateReferral', { referral_id: referralId, status: 'completed' }, KEY_B);
        assert.equal(skip.status, 409, 'pending cannot jump to completed');
        const accept = await call('POST', 'partnerUpdateReferral', { referral_id: referralId, status: 'accepted', response_notes: 'Meeting booked' }, KEY_B);
        assert.equal(accept.status, 200);
        const accepted = await call('GET', 'partnerListReferrals', undefined, KEY_B, { ecosystem_id: ECO_ID, direction: 'incoming', status: 'accepted' });
        assert.equal(accepted.body.referrals.find((r) => r.referral_id === referralId).entrepreneur.email, 'ref1@example.com', 'email arrives once accepted');
        const complete = await call('POST', 'partnerUpdateReferral', { referral_id: referralId, status: 'completed', outcome: 'service_delivered' }, KEY_B);
        assert.equal(complete.status, 200);
        const doc = (await db.collection('referrals').doc(referralId).get()).data();
        assert.equal(doc.status, 'completed');
        assert.ok(doc.accepted_at && doc.closed_at);
    });
});
(0, node_test_1.describe)('activity and participation from partner systems', () => {
    (0, node_test_1.before)(seed);
    (0, node_test_1.it)('logs activity with the fact shared and notes private, upserting on the partner\'s ID', async () => {
        await pushPerson(KEY_A, ORG_A, 'act-1', 'act1@example.com');
        const payload = {
            ecosystem_id: ECO_ID, person_external_ref: { source: 'crm', id: 'act-1' },
            activity_external_ref: { source: 'crm', id: 'mtg-1' }, type: 'meeting', date: '2026-09-24', notes: 'private',
        };
        const first = await call('POST', 'partnerLogActivity', payload, KEY_A);
        assert.equal(first.status, 201, JSON.stringify(first.body));
        const second = await call('POST', 'partnerLogActivity', { ...payload, share_fact: false }, KEY_A);
        assert.equal(second.body.activity_id, first.body.activity_id);
        const doc = (await db.collection('interactions').doc(first.body.activity_id).get()).data();
        assert.equal(doc.author_org_id, ORG_A);
        assert.equal(doc.visibility, 'eso_private');
    });
    (0, node_test_1.it)('two partners using the same source and ID each resolve their own person', async () => {
        const a = await pushPerson(KEY_A, ORG_A, 'same-42', 'same-a@example.com');
        const b = await pushPerson(KEY_B, ORG_B, 'same-42', 'same-b@example.com');
        assert.equal(a.status, 201);
        assert.equal(b.status, 201, 'a different person under the same partner-chosen ID must not collide');
        assert.notEqual(a.body.nexus_id, b.body.nexus_id);
        const readBack = await call('GET', 'partnerGetPerson', undefined, KEY_B, { source: 'crm', id: 'same-42' });
        assert.equal(readBack.body.person.nexus_id, b.body.nexus_id);
    });
    (0, node_test_1.it)('two partners using the same participation ID never overwrite each other', async () => {
        await pushPerson(KEY_A, ORG_A, 'part-1', 'part1@example.com');
        await pushPerson(KEY_B, ORG_B, 'part-1', 'part1@example.com');
        const body = (name, orgId) => ({
            person_external_ref: { source: 'crm', id: 'part-1' },
            participation_external_ref: { source: 'crm', id: 'part-1_membership' },
            ecosystem_id: ECO_ID, eso_org_id: orgId, participation_type: 'membership',
            name, status: 'active', start_date: '2026-01-01',
        });
        const a = await call('POST', 'partnerUpsertParticipation', body('A membership', ORG_A), KEY_A);
        const b = await call('POST', 'partnerUpsertParticipation', body('B membership', ORG_B), KEY_B);
        assert.equal(a.status, 201, JSON.stringify(a.body));
        assert.equal(b.status, 201, JSON.stringify(b.body));
        assert.notEqual(a.body.participation_id, b.body.participation_id);
        const aDoc = (await db.collection('participations').doc(a.body.participation_id).get()).data();
        assert.equal(aDoc.name, 'A membership');
        assert.equal(aDoc.provider_org_id, ORG_A);
    });
});
// ─── The network view, as a signed-in staff member ────────────────────────────
const AUTH_EMULATOR = 'http://127.0.0.1:59099';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:59099';
/** Create an emulator auth user and return an ID token for it. */
const signUp = async (email) => {
    const res = await fetch(`${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'password123', returnSecureToken: true }),
    });
    const json = await res.json();
    return { uid: json.localId, idToken: json.idToken };
};
const viewAs = async (idToken, orgId) => {
    const res = await fetch(`${FUNCTIONS_BASE}/getNetworkView`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ ecosystem_id: ECO_ID, acting_org_id: orgId }),
    });
    return { status: res.status, body: await res.json() };
};
const signOrg = async (orgId) => {
    for (const type of content_1.ORG_REQUIRED_AGREEMENTS) {
        await db.collection('org_agreement_acceptances').doc(`${orgId}_${ECO_ID}_${type}`).set({
            org_id: orgId, ecosystem_id: ECO_ID, agreement_type: type, version: content_1.AGREEMENT_VERSIONS[type], signed_at: new Date().toISOString(),
        });
    }
};
(0, node_test_1.describe)('getNetworkView — what a partner sees', () => {
    let staffB = { uid: '', idToken: '' };
    let personId = '';
    (0, node_test_1.before)(async () => {
        await seed();
        staffB = await signUp(`staff-b-${Date.now()}@partner-b.example.org`);
        await db.collection('people').doc(staffB.uid).set({
            id: staffB.uid, auth_uid: staffB.uid, first_name: 'Bea', last_name: 'Staff', email: 'bea@partner-b.example.org',
            system_role: 'eso_staff', organization_id: ORG_B, ecosystem_id: ECO_ID, ecosystem_ids: [ECO_ID],
        });
        // Partner A works with a founder, logs a meeting with notes, and refers them to B.
        const pushed = await pushPerson(KEY_A, ORG_A, 'view-1', `view1-${Date.now()}@example.com`);
        personId = pushed.body.nexus_id;
        await call('POST', 'partnerLogActivity', {
            ecosystem_id: ECO_ID, person_external_ref: { source: 'crm', id: 'view-1' },
            type: 'meeting', date: '2026-09-20', notes: 'SECRET NOTE from A',
        }, KEY_A);
        await call('POST', 'partnerUpsertParticipation', {
            person_external_ref: { source: 'crm', id: 'view-1' }, participation_external_ref: { source: 'crm', id: 'view-1_prog' },
            ecosystem_id: ECO_ID, eso_org_id: ORG_A, participation_type: 'program', name: 'SECRET PROGRAM NAME', status: 'active', start_date: '2026-01-01',
        }, KEY_A);
        await call('POST', 'partnerCreateReferral', {
            ecosystem_id: ECO_ID, person_external_ref: { source: 'crm', id: 'view-1' }, receiving_org_id: ORG_B,
            notes: 'Intro for B', entrepreneur_agreed: true,
        }, KEY_A);
    });
    (0, node_test_1.it)('an unsigned partner sees only its own records', async () => {
        const { status, body } = await viewAs(staffB.idToken, ORG_B);
        assert.equal(status, 200, JSON.stringify(body));
        assert.equal(body.viewer.org_has_signed, false);
        // Its own records only (it may have some from earlier suites) — nothing of A's.
        assert.ok(body.interactions.every((i) => i.author_org_id === ORG_B), JSON.stringify(body.interactions));
        assert.ok(body.participations.every((p) => p.provider_org_id === ORG_B), JSON.stringify(body.participations));
        // B is a party to the referral, so it still sees that — its own inbox.
        assert.ok(body.referrals.some((r) => r.notes === 'Intro for B'));
    });
    (0, node_test_1.it)('once signed, it sees the facts about someone it works with — never A\'s notes or program name', async () => {
        await signOrg(ORG_B);
        const { status, body } = await viewAs(staffB.idToken, ORG_B);
        assert.equal(status, 200);
        const text = JSON.stringify(body);
        assert.ok(!text.includes('SECRET NOTE from A'), 'notes must never leave the server');
        assert.ok(!text.includes('SECRET PROGRAM NAME'), 'details need the entrepreneur\'s consent');
        const meeting = body.interactions.find((i) => i.author_org_id === ORG_A);
        assert.equal(meeting?._access, 'fact');
        assert.ok(body.people.some((p) => p.id === personId && p._visibility === 'works_with'));
        const person = body.people.find((p) => p.id === personId);
        assert.deepEqual(person.external_refs, [], "B never sees A's record IDs");
    });
    (0, node_test_1.it)('refuses someone acting for an organization they do not belong to', async () => {
        const { body } = await viewAs(staffB.idToken, ORG_A);
        assert.equal(body.viewer.org_id, ORG_B, 'falls back to the caller\'s own organization');
    });
});
(0, node_test_1.describe)('outreach protections', () => {
    (0, node_test_1.it)('rejects multiple addresses and protects the shared identity on later syncs', async () => {
        const original = await pushPerson(KEY_A, ORG_A, 'fixed-email', 'fixed@example.com');
        assert.equal(original.status, 201);
        const changed = await pushPerson(KEY_A, ORG_A, 'fixed-email', 'changed@example.com');
        assert.equal(changed.status, 409);
        assert.equal(changed.body.reason, 'email_change_requires_review');
        assert.equal((await db.collection('people').doc(original.body.nexus_id).get()).get('email'), 'fixed@example.com');
        assert.equal((await pushPerson(KEY_A, ORG_A, 'multi', 'first@example.com,second@example.com')).status, 400);
    });
    (0, node_test_1.it)('serializes concurrent sends and enforces a rolling recipient limit across organizations', async () => {
        const email = 'rolling@example.com';
        const now = Date.now();
        const send = (org, time = now) => (0, outreach_1.reserveMail)(db, email, org, 'access_invite', time);
        assert.equal((await Promise.all([send('a'), send('a')])).filter(Boolean).length, 1);
        assert.ok(await send('b'));
        assert.ok(await send('c'));
        assert.equal(await send('d'), null);
        assert.ok(await send('a', now + 86400000));
    });
    (0, node_test_1.it)('limits a partner across different recipients and message types', async () => {
        for (let i = 0; i < 25; i++)
            assert.ok(await (0, outreach_1.reserveMail)(db, 'limit' + i + '@example.com', 'burst', 'access_invite'));
        assert.equal(await (0, outreach_1.reserveMail)(db, 'another@example.com', 'burst', 'referral_follow_up'), null);
    });
    (0, node_test_1.it)('requires confirmation to mute and report, keeps privacy notices separate', async () => {
        const email = 'mute@example.com';
        const token = await (0, outreach_1.reserveMail)(db, email, 'a', 'access_invite');
        const url = FUNCTIONS_BASE + '/stopOutreach?token=' + token;
        assert.equal((await fetch(url)).status, 200);
        const pref = db.collection('outreach_preferences').doc((0, outreach_1.mailbox)(email));
        assert.equal((await pref.get()).exists, false);
        for (let i = 0; i < 2; i++) {
            assert.equal((await fetch(url, { method: 'POST', body: new URLSearchParams({ choice: 'report' }) })).status, 200);
        }
        assert.equal((await pref.get()).get('muted'), true);
        assert.equal(await (0, outreach_1.reserveMail)(db, email.toUpperCase(), 'b', 'referral_decision_update'), null);
        assert.ok(await (0, outreach_1.reserveMail)(db, email, 'a', 'privacy_notice'));
        assert.ok((await db.collection('outreach_reports').doc((0, crypto_1.createHash)('sha256').update(token).digest('hex')).get()).exists);
    });
});
(0, node_test_1.describe)('partner outreach administration', () => {
    (0, node_test_1.it)('only a platform admin can pause all optional mail from a partner', async () => {
        const { uid, idToken } = await signUp('operator-' + Date.now() + '@example.com');
        const org = 'org_outreach_test';
        await db.collection('organizations').doc(org).set({ id: org, name: 'Mail test' });
        const account = db.collection('people').doc(uid);
        const manage = (paused) => fetch(FUNCTIONS_BASE + '/manageOutreach', {
            method: 'POST', headers: { Authorization: 'Bearer ' + idToken, 'Content-Type': 'application/json' },
            body: JSON.stringify({ org_id: org, paused, ecosystem_id: ECO_ID }),
        });
        await account.set({ system_role: 'eso_admin' });
        assert.equal((await manage(true)).status, 403);
        await account.update({ system_role: 'platform_admin' });
        assert.equal((await manage(true)).status, 200);
        const email = 'paused-' + Date.now() + '@example.com';
        assert.equal(await (0, outreach_1.reserveMail)(db, email, org, 'access_invite'), null);
        assert.ok(await (0, outreach_1.reserveMail)(db, email, org, 'privacy_notice'));
        assert.equal((await manage(false)).status, 200);
        assert.ok(await (0, outreach_1.reserveMail)(db, email, org, 'access_invite'));
    });
});
(0, node_test_1.describe)('formal introduction contact release', () => {
    (0, node_test_1.it)('keeps structured contact details off the shared record and releases them on acceptance', async () => {
        const sender = await signUp('form-sender-' + Date.now() + '@example.com');
        const receiver = await signUp('form-receiver-' + Date.now() + '@example.com');
        const org = 'org_form_receiver';
        await db.collection('organizations').doc(org).set({ id: org, name: 'Formal test provider', roles: ['eso'], ecosystem_ids: [ECO_ID] });
        await signOrg(org);
        for (const [uid, organization_id] of [[sender.uid, ORG_A], [receiver.uid, org]]) {
            const account = { organization_id, ecosystem_id: ECO_ID, system_role: 'eso_staff', status: 'active' };
            await db.collection('people').doc(uid).set({ ...account, id: uid, first_name: 'Form', last_name: 'Staff', email: uid + '@example.com', auth_uid: uid, ecosystem_ids: [ECO_ID] });
            await db.collection('person_memberships').doc(uid).set({ ...account, person_id: uid });
        }
        const submit = (agreed) => fetch(FUNCTIONS_BASE + '/submitReferralForm', {
            method: 'POST', headers: { Authorization: 'Bearer ' + sender.idToken, 'Content-Type': 'application/json' },
            body: JSON.stringify({ receiving_org_id: org, venture_name: 'Test Studio', contact_phone: '555-0123',
                contact_email: 'formal@example.com', allow_intro_contact: agreed }),
        });
        assert.equal((await submit(false)).status, 400);
        const res = await submit(true);
        const result = await res.json();
        assert.ok(result.referral_id, JSON.stringify(result));
        const record = db.collection('referrals').doc(result.referral_id);
        assert.doesNotMatch(JSON.stringify((await record.get()).data()), /555-0123|formal@example/);
        const referral = async () => (await viewAs(receiver.idToken, org)).body.referrals.find((r) => r.id === record.id);
        assert.equal((await referral()).introduction_contact, undefined);
        await record.update({ status: 'accepted' });
        assert.deepEqual((await referral()).introduction_contact, { email: 'formal@example.com', phone: '555-0123' });
    });
});
(0, node_test_1.describe)('founder approval', () => {
    (0, node_test_1.before)(seed);
    (0, node_test_1.it)('holds commercial introductions until an explicit one-time decision', async () => {
        const org = 'org_commercial';
        await db.collection('organizations').doc(org).set({ name: 'Agency <test>', tax_status: 'for_profit',
            ecosystem_ids: [ECO_ID], roles: ['eso'] });
        const id = 'held-' + Date.now();
        await pushPerson(KEY_A, ORG_A, id, id + '@example.com');
        const submit = (ref) => call('POST', 'partnerCreateReferral', {
            ecosystem_id: ECO_ID, receiving_org_id: org, entrepreneur_agreed: true, notes: 'Requested advice',
            person_external_ref: { source: 'crm', id }, referral_external_ref: { source: 'crm', id: ref },
        }, KEY_A);
        const result = await submit(id);
        assert.equal(result.body.status, 'awaiting_founder', JSON.stringify(result.body));
        const referral = db.collection('referrals').doc(result.body.referral_id);
        assert.equal((await referral.get()).exists, false);
        assert.equal((await submit(id)).body.referral_id, referral.id);
        const token = 'd'.repeat(64);
        const request = db.collection('introduction_requests').doc(referral.id);
        await request.update({ digest: (0, crypto_1.createHash)('sha256').update(token).digest('hex') });
        const query = { id: referral.id, token };
        assert.equal((await call('GET', 'reviewIntroduction', undefined, undefined, query)).status, 200);
        assert.equal((await referral.get()).exists, false);
        const answer = (choice, secret = token) => call('POST', 'reviewIntroduction', { choice }, undefined, { ...query, token: secret });
        assert.equal((await answer('approve', 'a'.repeat(64))).status, 410);
        assert.equal((await answer('approve')).status, 200);
        assert.ok((await referral.get()).get('founder_approved_at'));
        assert.equal((await answer('decline')).status, 410);
        const second = await submit(id + '-2');
        query.id = second.body.referral_id;
        await db.collection('introduction_requests').doc(query.id).update({ digest: (0, crypto_1.createHash)('sha256').update(token).digest('hex') });
        assert.equal((await answer('decline')).status, 200);
        assert.equal((await db.collection('referrals').doc(query.id).get()).exists, false);
    });
});
(0, node_test_1.describe)('Trust Center controls', () => {
    (0, node_test_1.it)('binds decisions to the founder and enforces a report across contact channels', async () => {
        const { getAuth } = await Promise.resolve().then(() => __importStar(require('firebase-admin/auth')));
        const email = 'trust-' + Date.now() + '@example.com';
        const owner = await signUp(email);
        const other = await signUp('other-' + email);
        const org = 'org_trust_receiver';
        await db.collection('organizations').doc(org).set({ name: 'Test partner', roles: ['eso'],
            membership_tier: 'referral_partner', ecosystem_ids: [ECO_ID] });
        for (const account of [owner, other]) {
            await getAuth().updateUser(account.uid, { emailVerified: true });
            await db.collection('people').doc(account.uid).set({ system_role: 'entrepreneur', ecosystem_ids: [ECO_ID],
                email: account === owner ? email : 'other-' + email });
        }
        const id = db.collection('referrals').doc().id;
        const row = { id, referring_org_id: ORG_A, receiving_org_id: org, subject_person_id: owner.uid,
            ecosystem_id: ECO_ID, status: 'pending' };
        assert.equal(await (0, trust_1.routeReferral)(db, row), 'awaiting_founder');
        const manage = (token, action, target) => fetch(FUNCTIONS_BASE + '/trustCenter', {
            method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ecosystem_id: ECO_ID, action, id: target, person_id: owner.uid }),
        });
        assert.equal((await manage(other.idToken, 'approve', id)).status, 409);
        await (0, trust_1.recordAccess)(db, org, ECO_ID, [owner.uid, owner.uid], 'Test');
        const data = await (await manage(owner.idToken, 'report', org)).json();
        assert.deepEqual(data.blocked, [org], JSON.stringify(data));
        assert.equal(data.history.length, 1);
        assert.equal(data.requests[0].id, id);
        assert.equal((await manage(owner.idToken, 'approve', id)).status, 409);
        assert.equal(await (0, trust_1.routeReferral)(db, { ...row, id: id + 'b' }), 'unavailable');
        assert.equal(await (0, outreach_1.reserveMail)(db, email, org, 'access_invite'), null);
        assert.equal((await manage(owner.idToken, 'restore', org)).status, 200);
        assert.equal((await manage(owner.idToken, 'approve', id)).status, 200);
        assert.ok((await db.collection('referrals').doc(id).get()).exists);
    });
});
