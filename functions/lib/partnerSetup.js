"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setPartnerTier = setPartnerTier;
exports.onboardingContacts = onboardingContacts;
const partnerRouting_1 = require("./partnerRouting");
const content_1 = require("./agreements/content");
// Changing a tier is an operator decision, never a side effect of a tax-status edit.
// Invalidate old tier-only signatures when switching back to a former tier.
async function setPartnerTier(db, uid, org, eco, previous, tier) {
    if (!(0, partnerRouting_1.validId)(org) || !(0, partnerRouting_1.validId)(eco) || org === 'org_nexus_admin' || previous === tier ||
        (tier !== 'member' && tier !== 'referral_partner'))
        return false;
    return db.runTransaction(async (tx) => {
        const ref = db.doc('organizations/' + org);
        const current = await tx.get(ref);
        const networks = current.get('ecosystem_ids') || [];
        if (!current.get('roles')?.includes('eso') || current.get('status') === 'archived' ||
            !networks.includes(eco) || (0, content_1.membershipTierOf)(current.data()) !== previous)
            return false;
        const types = (0, content_1.requiredAgreementsFor)(tier).filter(t => t !== 'data_usage_agreement');
        const docs = await tx.getAll(...networks.flatMap(n => types.map(t => db.doc('org_agreement_acceptances/' + org + '_' + n + '_' + t))));
        const now = new Date().toISOString();
        for (const d of docs)
            if (d.exists && !d.get('revoked_at')) {
                tx.update(d.ref, { revoked_at: now, revoked_by_uid: uid, revoked_reason: 'Membership tier changed' });
            }
        tx.update(ref, { membership_tier: tier, updated_at: now });
        tx.create(db.collection('pilot_audit').doc(), { action: 'membership_tier', previous, tier, networks, target: ref.path, changed_by: uid, changed_at: new Date() });
        return true;
    });
}
async function onboardingContacts(db, org, eco) {
    const [ms, invitations] = await Promise.all(['person_memberships', 'invites'].map(name => db.collection(name).where('organization_id', '==', org).get()));
    const ids = [...new Set(ms.docs.filter(m => m.get('ecosystem_id') === eco && m.get('system_role') === 'eso_admin' &&
            m.get('status') === 'active').map(m => m.get('person_id')).filter(partnerRouting_1.validId))];
    const people = ids.length ? await db.getAll(...ids.map(id => db.doc('people/' + id))) : [];
    const admins = people.filter(p => p.exists && p.get('status') !== 'revoked').map(p => String(p.get('email') || '').trim().toLowerCase()).filter(Boolean);
    const pending = invitations.docs.filter(i => i.get('ecosystem_id') === eco && i.get('invited_role') === 'eso_admin' &&
        ['pending', 'expired'].includes(i.get('status'))).map(i => ({ email: i.get('email'),
        expired: i.get('status') === 'expired' || Date.parse(i.get('expires_at')) <= Date.now() }));
    return { admins, pending };
}
