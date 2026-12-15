"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.blocked = exports.hash = exports.day = void 0;
exports.routeReferral = routeReferral;
exports.decide = decide;
exports.recordAccess = recordAccess;
const node_crypto_1 = require("node:crypto");
const outreach_1 = require("./outreach");
exports.day = 86400000;
const hash = (s) => (0, node_crypto_1.createHash)('sha256').update(s).digest('hex');
exports.hash = hash;
const blocked = (prefs, org) => !!org && prefs?.blocked?.includes(org);
exports.blocked = blocked;
// The referral collection drives partner reads AND webhooks. Never put an
// unapproved introduction there, even briefly.
async function routeReferral(db, row, contact) {
    const id = row.id;
    const receiver = db.collection('organizations').doc(row.receiving_org_id);
    const person = row.subject_person_id && db.collection('people').doc(row.subject_person_id);
    return db.runTransaction(async (tx) => {
        const org = await tx.get(receiver);
        if (!org.exists || org.get('status') === 'archived')
            return 'unavailable';
        for (const party of [row.referring_org_id, receiver.id]) {
            if (party && (await tx.get(db.collection('partner_controls').doc(party))).get('suspended'))
                return 'unavailable';
        }
        const founder = person ? (await tx.get(person)).data() : undefined;
        const email = String(founder?.email || contact?.email || '').trim().toLowerCase();
        const prefs = email ? (await tx.get(db.collection('outreach_preferences').doc((0, outreach_1.mailbox)(email)))).data() : undefined;
        if ((0, exports.blocked)(prefs, receiver.id) || (0, exports.blocked)(prefs, row.referring_org_id))
            return 'unavailable';
        const hold = org.get('requires_founder_approval') === true || org.get('tax_status') === 'for_profit' || org.get('membership_tier') === 'referral_partner';
        if (hold && !(0, outreach_1.singleAddress)(email))
            return 'unavailable';
        if (hold) {
            // Suppressed mail must not leave an unlimited stream in the portal.
            const budget = db.collection('introduction_limits').doc((0, outreach_1.mailbox)(email));
            const recent = ((await tx.get(budget)).get('at') || []).filter((t) => t > Date.now() - exports.day);
            if (recent.length >= 3)
                return 'unavailable';
            tx.set(budget, { at: [...recent, Date.now()] });
            tx.create(db.collection('introduction_requests').doc(id), {
                row, email, contact: contact || null, person_id: row.subject_person_id,
                ecosystem_id: row.ecosystem_id, recipient: org.get('name') || receiver.id,
                status: 'awaiting_founder', expires: Date.now() + 7 * exports.day,
            });
            return 'awaiting_founder';
        }
        if (contact)
            tx.create(db.collection('referral_contacts').doc(id), contact);
        tx.create(db.collection('referrals').doc(id), row);
        return 'pending';
    });
}
async function decide(db, id, approve, actor) {
    return db.runTransaction(async (tx) => {
        const ref = db.collection('introduction_requests').doc(id);
        const d = (await tx.get(ref)).data();
        if (!d || d.status !== 'awaiting_founder' || d.expires <= Date.now())
            return false;
        if ('token' in actor ? d.digest !== (0, exports.hash)(actor.token) :
            d.person_id !== actor.uid || d.ecosystem_id !== actor.ecosystem)
            return false;
        const row = d.row;
        const now = new Date().toISOString();
        if (approve) {
            const org = await tx.get(db.collection('organizations').doc(row.receiving_org_id));
            const prefs = (await tx.get(db.collection('outreach_preferences').doc((0, outreach_1.mailbox)(d.email)))).data();
            for (const party of [row.referring_org_id, org.id]) {
                if (party && (await tx.get(db.collection('partner_controls').doc(party))).get('suspended'))
                    return false;
            }
            if (org.get('status') === 'archived' || !org.get('ecosystem_ids')?.includes(row.ecosystem_id) || org.get('name') !== d.recipient ||
                (0, exports.blocked)(prefs, org.id) || (0, exports.blocked)(prefs, row.referring_org_id))
                return false;
            if (d.person_id) {
                const p = await tx.get(db.collection('people').doc(d.person_id));
                if (String(p.get('email') || '').trim().toLowerCase() !== d.email)
                    return false;
            }
            if (d.contact)
                tx.create(db.collection('referral_contacts').doc(id), d.contact);
            tx.create(db.collection('referrals').doc(id), { ...row, entrepreneur_agreed: true,
                founder_approved_at: now, delivered_at: now, updated_at: now });
        }
        tx.set(ref, { status: approve ? 'approved' : 'declined', decided_at: now,
            person_id: d.person_id, ecosystem_id: d.ecosystem_id, recipient: d.recipient,
            notification: d.notification || null, expires: d.expires });
        return true;
    });
}
// Record one disclosure per partner, founder and UTC day, even on repeated polls.
async function recordAccess(db, org, eco, ids, via) {
    const now = Date.now();
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length)
        return;
    const writer = db.bulkWriter();
    const writes = unique.map(person_id => writer.set(db.collection('profile_access')
        .doc((0, exports.hash)(JSON.stringify([org, eco, person_id, Math.floor(now / exports.day)]))), { person_id, org_id: org, ecosystem_id: eco, at: now, via }));
    await writer.close();
    await Promise.all(writes);
}
