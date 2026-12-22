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
exports.networkChoice = exports.planNetworkChoice = exports.shouldAsk = exports.homeOrgIds = void 0;
/**
 * Which networks an entrepreneur is in, chosen by them.
 *
 * An organization can belong to several networks, and the people it serves are
 * offered all of them: every network starts ticked, and they untick any they
 * do not want. Nothing is joined until they agree. A network they untick is
 * recorded as left, so no partner sync puts them back (see
 * `supersededByFounder` in consent/recordConsent.ts).
 *
 *   networkChoice  { action: 'offer' }
 *   networkChoice  { action: 'choose', network_ids, consent }
 */
const admin = __importStar(require("firebase-admin"));
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const terms_1 = require("./consent/terms");
const recordConsent_1 = require("./consent/recordConsent");
const networks_1 = require("./networks");
const partnerApi_1 = require("./partnerApi");
const pilotAccess_1 = require("./pilotAccess");
const strings = (value) => Array.isArray(value) ? value.filter((v) => typeof v === 'string' && v !== '') : [];
/**
 * The organizations that hold their own ID for this person: the ones that
 * sent them here or whose sign-in they used. Identifiers from a provider that
 * does not map its keys carry the provider ID instead of an owner.
 */
const homeOrgIds = (externalRefs) => {
    const refs = Array.isArray(externalRefs) ? externalRefs : [];
    return [...new Set(refs.flatMap((ref) => {
            const owner = ref?.owner_org_id || /^oidc_([^:]+):/.exec(ref?.source || '')?.[1];
            return owner ? [owner] : [];
        }))];
};
exports.homeOrgIds = homeOrgIds;
/** Ask when there is more than one network and at least one is unanswered. */
const shouldAsk = (offered) => offered.length > 1 && offered.some((n) => n.status === 'new');
exports.shouldAsk = shouldAsk;
const planNetworkChoice = (offered, chosen) => {
    const ids = new Set(strings(chosen));
    if (!Array.isArray(chosen) || [...ids].some((id) => !offered.some((n) => n.id === id))) {
        return { ok: false, error: 'Choose from the networks offered.' };
    }
    if (ids.size === 0)
        return { ok: false, error: 'Choose at least one network.' };
    const pick = (test) => offered.filter(test).map((n) => n.id);
    return {
        ok: true,
        join: pick((n) => ids.has(n.id) && n.status !== 'joined'),
        keep: pick((n) => ids.has(n.id) && n.status === 'joined'),
        leave: pick((n) => !ids.has(n.id) && n.status !== 'left'),
    };
};
exports.planNetworkChoice = planNetworkChoice;
const loadPerson = async (db, uid) => {
    const snap = await db.collection('people').doc(uid).get();
    const person = snap.data();
    if (!person || person.system_role !== 'entrepreneur' || person.status === 'revoked' || person.merged_into)
        return null;
    const memberships = (await db.collection('person_memberships').where('person_id', '==', uid).get()).docs
        .map((d) => d.data())
        .filter((m) => m.status === 'active');
    // Staff networks follow their organization, not a personal choice.
    if (memberships.some((m) => m.system_role !== 'entrepreneur'))
        return null;
    return { person, memberships };
};
const loadOffer = async (db, uid) => {
    const loaded = await loadPerson(db, uid);
    if (!loaded)
        return null;
    const { person, memberships } = loaded;
    const homeOrgs = (0, exports.homeOrgIds)(person.external_refs).slice(0, 10);
    const homeNetworks = await Promise.all(homeOrgs.map(async (orgId) => {
        const org = await db.collection('organizations').doc(orgId).get();
        if (!strings(org.get('roles')).includes('eso') || await (0, pilotAccess_1.integrationBlock)(db, orgId))
            return [];
        return strings(org.get('ecosystem_ids'));
    }));
    const ids = [...new Set([
            ...memberships.map((m) => m.ecosystem_id),
            ...strings(person.ecosystem_ids),
            ...strings([person.ecosystem_id]),
            ...homeNetworks.flat(),
        ])].filter(Boolean);
    const [profile, ...records] = await Promise.all([
        db.collection('network_profiles').doc(uid).get(),
        ...ids.map((id) => db.collection('ecosystems').doc(id).get()),
    ]);
    // A network kept off the public sign-up list is still offered to the people
    // its organizations serve.
    const named = (0, networks_1.signupNetworks)(records.map((r) => ({ id: r.id, data: { ...r.data(), hidden_from_signup: false } })));
    const left = new Set(strings(profile.get('withdrawn_ecosystems')));
    const networks = await Promise.all(named.map(async (network) => {
        if (left.has(network.id))
            return { ...network, status: 'left' };
        const accepted = await Promise.all(terms_1.FOUNDER_AGREEMENTS.map((type) => db.collection('agreement_acceptances').doc(`${uid}_${network.id}_${type}`).get()));
        const current = accepted.every((doc) => doc.exists && (0, terms_1.acceptanceIsCurrent)(doc.get('accepted_at')));
        return { ...network, status: current ? 'joined' : 'new' };
    }));
    return { person, homeOrgs, networks };
};
const leaveNetwork = async (db, uid, ecosystemId) => {
    const now = new Date().toISOString();
    const membershipRef = db.collection('person_memberships').doc(`${uid}_${ecosystemId}_none`);
    const membership = await membershipRef.get();
    const batch = db.batch();
    batch.set(db.collection('network_profiles').doc(uid), {
        person_id: uid,
        ecosystem_ids: firestore_1.FieldValue.arrayRemove(ecosystemId),
        terms_accepted_ecosystems: firestore_1.FieldValue.arrayRemove(ecosystemId),
        directory_listed_ecosystems: firestore_1.FieldValue.arrayRemove(ecosystemId),
        detail_sharing_ecosystems: firestore_1.FieldValue.arrayRemove(ecosystemId),
        cross_network_ecosystems: firestore_1.FieldValue.arrayRemove(ecosystemId),
        withdrawn_ecosystems: firestore_1.FieldValue.arrayUnion(ecosystemId),
        choices_updated_at: { [ecosystemId]: now },
        consent_updated_at: now,
    }, { merge: true });
    if (membership.exists)
        batch.update(membershipRef, { status: 'revoked', updated_at: now });
    batch.set(db.collection('consent_events').doc(), {
        timestamp: now,
        actor_id: uid,
        action: 'revoked',
        resource_id: uid,
        viewer_id: ecosystemId,
        reason: 'Chose not to be in this network.',
    });
    batch.set(db.collection('audit_logs').doc(), {
        event: 'founder_network_declined',
        actor: uid,
        details: { person_id: uid, ecosystem_id: ecosystemId },
        created_at: now,
    });
    await batch.commit();
};
/**
 * A venture that came with the person was filed under one network. File it
 * under the others they are in, so it can appear beside them there. Records
 * managed by anyone else are left alone.
 */
const fileVentures = async (db, person, homeOrgs, networkIds) => {
    const ids = new Set(strings([
        person.organization_id,
        ...(person.organization_affiliations || [])
            .filter((a) => a.status === 'active')
            .map((a) => a.organization_id),
    ]));
    const filed = new Set();
    await Promise.all([...ids].map(async (id) => {
        const org = await db.collection('organizations').doc(id).get();
        const cameWithThem = org.get('source') === 'oidc_shell' || homeOrgs.includes(org.get('created_by_org_id'));
        if (!org.exists || strings(org.get('roles')).includes('eso') || !cameWithThem)
            return;
        await org.ref.update({ ecosystem_ids: firestore_1.FieldValue.arrayUnion(...networkIds), updated_at: new Date().toISOString() });
        filed.add(id);
    }));
    // Their link to the venture names its networks too. Returned, not written,
    // so the person record is updated once.
    return (person.organization_affiliations || []).map((a) => filed.has(a.organization_id) && a.ecosystem_ids?.length
        ? { ...a, ecosystem_ids: [...new Set([...a.ecosystem_ids, ...networkIds])] }
        : a);
};
exports.networkChoice = (0, https_1.onRequest)({ invoker: 'public', cors: true }, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    let uid;
    try {
        uid = (await admin.auth().verifyIdToken((req.get('Authorization') || '').replace(/^Bearer /, ''))).uid;
    }
    catch {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    const db = admin.firestore();
    res.set('Cache-Control', 'no-store');
    const offer = await loadOffer(db, uid);
    if (!offer) {
        res.json({ ok: true, ask: false, networks: [] });
        return;
    }
    const { person, homeOrgs, networks } = offer;
    if (req.body?.action !== 'choose') {
        res.json({ ok: true, ask: (0, exports.shouldAsk)(networks), networks });
        return;
    }
    const plan = (0, exports.planNetworkChoice)(networks, req.body?.network_ids);
    if (plan.ok === false) {
        res.status(400).json({ error: plan.error });
        return;
    }
    const terms = await (0, terms_1.buildConsentTerms)();
    const consent = plan.join.length ? (0, terms_1.parseFounderConsent)(req.body?.consent, terms) : null;
    if (consent?.ok === false) {
        res.status(consent.status).json({
            reason: consent.reason,
            error: consent.reason === 'terms_outdated' ? 'The terms were just updated. Refresh the page to read them.' : 'Agree to the terms to join.',
        });
        return;
    }
    const chosen = [...plan.keep, ...plan.join];
    const personRef = db.collection('people').doc(uid);
    // The home network must be one they are in. Set it before the memberships:
    // the sync trigger always keeps the home network on the person.
    const home = chosen.includes(person.ecosystem_id) ? person.ecosystem_id : chosen[0];
    await personRef.update({ ecosystem_id: home, updated_at: new Date().toISOString() });
    for (const id of plan.leave)
        await leaveNetwork(db, uid, id);
    for (const id of plan.join) {
        if (consent?.ok) {
            await (0, recordConsent_1.recordFounderConsent)(db, { personId: uid, ecosystemId: id, choices: consent.value, terms, via: 'network_choice' });
        }
    }
    for (const id of chosen)
        await (0, partnerApi_1.ensureEcosystemMembership)(db, uid, id);
    const affiliations = await fileVentures(db, person, homeOrgs, chosen);
    // Everything read through the access rules depends on this list, and the
    // app reloads as soon as this returns, so do not wait for the trigger.
    await personRef.update({
        ecosystem_ids: [...chosen].sort(),
        ...(affiliations.length ? { organization_affiliations: affiliations } : {}),
    });
    res.json({ ok: true, joined: chosen, left: networks.map((n) => n.id).filter((id) => !chosen.includes(id)) });
});
