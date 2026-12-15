"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stopOutreach = exports.optionalTypes = exports.singleAddress = exports.mailbox = void 0;
exports.reserveMail = reserveMail;
const node_crypto_1 = require("node:crypto");
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const day = 86_400_000;
const digest = (value) => (0, node_crypto_1.createHash)('sha256').update(value).digest('hex');
const mailbox = (email) => digest(email.trim().toLowerCase());
exports.mailbox = mailbox;
const singleAddress = (email) => /^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/.test(email);
exports.singleAddress = singleAddress;
exports.optionalTypes = new Set([
    'introduction_request', 'access_invite', 'agreement_reminder', 'consent_access_request', 'referral_follow_up',
    'referral_sender_reminder', 'referral_sender_follow_up', 'referral_decision_update',
]);
// Reserve before contacting the provider. Fail closed. A timeout may have
// delivered the message, so even uncertain attempts count against the limit.
async function reserveMail(db, email, org, type, now = Date.now()) {
    if (!(0, exports.singleAddress)(email))
        return null;
    const privacy = type === 'privacy_notice';
    const recipient = (0, exports.mailbox)(email);
    const sender = digest(org || 'network');
    const kind = privacy ? 'privacy' : 'optional';
    const budgets = db.collection('outreach_budgets');
    const target = budgets.doc(kind + '_to_' + recipient);
    const source = budgets.doc(kind + '_from_' + sender);
    const token = (0, node_crypto_1.randomBytes)(32).toString('hex');
    const allowed = await db.runTransaction(async (tx) => {
        const [to, from, preference] = await tx.getAll(target, source, db.collection('outreach_preferences').doc(recipient));
        const global = await tx.get(db.doc('pilot_settings/global'));
        if (global.get('mail_paused') || (org && (await tx.get(db.collection('partner_controls').doc(org))).get('suspended')))
            return false;
        const recent = (snap) => (snap.get('attempts') || []).filter(row => row.at > now - day);
        const inbox = recent(to);
        const outbox = recent(from);
        if (from.get('paused') || (!privacy && (preference.get('muted') || preference.get('blocked')?.includes(org))) ||
            inbox.length >= 3 || inbox.some(row => row.sender === sender) ||
            outbox.length >= (privacy ? 50 : 25))
            return false;
        const row = { at: now, sender };
        tx.set(target, { attempts: [...inbox, row] });
        tx.set(source, { org_id: org, attempts: [...outbox, row] }, { merge: true });
        if (!privacy)
            tx.set(db.collection('outreach_links').doc(digest(token)), {
                recipient, org_id: org, type, expires_at: new Date(now + 90 * day),
            });
        return true;
    });
    if (!allowed)
        console.warn('Outreach suppressed', { org, type });
    return allowed ? token : null;
}
// No preference changes on GET. A scanner following the link must be harmless.
exports.stopOutreach = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('Content-Security-Policy', "default-src 'none'; form-action 'self'; frame-ancestors 'none'");
    const token = String(req.query.token || '');
    if (!/^[a-f0-9]{64}$/.test(token)) {
        res.status(400).send('Invalid link.');
        return;
    }
    const db = (0, firestore_1.getFirestore)();
    const link = db.collection('outreach_links').doc(digest(token));
    const data = (await link.get()).data();
    if (!data || data.expires_at.toMillis() <= Date.now()) {
        res.status(410).send('This link has expired.');
        return;
    }
    if (req.method === 'GET') {
        res.type('html').send(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Nexus email preferences</title><main><h1>Stop optional Nexus emails?</h1>
      <p>This stops invitations, access requests, referral introductions, reminders and decision updates from all partners at this address. Privacy notices, account and operational messages continue.</p>
      <form method="post"><button name="choice" value="stop">Stop optional emails</button>
      <button name="choice" value="report">Stop and report unwanted outreach</button></form></main>`);
        return;
    }
    if (req.method !== 'POST' || !['stop', 'report'].includes(req.body?.choice)) {
        res.status(400).send('Confirm your choice.');
        return;
    }
    const batch = db.batch();
    batch.set(db.collection('outreach_preferences').doc(data.recipient), { muted: true, updated_at: new Date() }, { merge: true });
    if (req.body.choice === 'report')
        batch.create(db.collection('outreach_reports').doc(link.id), {
            org_id: data.org_id, type: data.type, reported_at: new Date(), status: 'open',
        });
    try {
        await batch.commit();
    }
    catch (e) {
        if (e.code !== 6)
            throw e;
    }
    res.send('Optional Nexus emails have been stopped for this address.');
});
