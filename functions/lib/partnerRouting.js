"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.approvalRequired = exports.validId = void 0;
exports.eligiblePartner = eligiblePartner;
exports.validRoute = validRoute;
exports.canSendFor = canSendFor;
const content_1 = require("./agreements/content");
const orgSignatures_1 = require("./agreements/orgSignatures");
const validId = (id) => typeof id === 'string' && /^[\w-]{1,160}$/.test(id);
exports.validId = validId;
const approvalRequired = (o) => o.requires_founder_approval === true ||
    o.tax_status === 'for_profit' || (0, content_1.membershipTierOf)(o) === 'referral_partner';
exports.approvalRequired = approvalRequired;
async function eligiblePartner(db, id, eco, tx) {
    if (!(0, exports.validId)(id) || !(0, exports.validId)(eco) || id === 'org_nexus_admin')
        return null;
    const read = (ref) => tx ? tx.get(ref) : ref.get();
    const [org, controls] = await Promise.all([read(db.doc('organizations/' + id)), read(db.doc('partner_controls/' + id))]);
    const data = org.data();
    if (!data || !data.roles?.includes('eso') || (data.status && data.status !== 'active') ||
        !data.ecosystem_ids?.includes(eco) || controls.get('suspended'))
        return null;
    const tier = (0, content_1.membershipTierOf)(data);
    const signatures = await Promise.all((0, content_1.requiredAgreementsFor)(tier).map(async (type) => {
        const sig = (await read(db.doc('org_agreement_acceptances/' + id + '_' + eco + '_' + type))).data();
        return sig?.org_id === id && sig.ecosystem_id === eco && sig.agreement_type === type ? sig : {};
    }));
    if (!(0, orgSignatures_1.evaluateOrgSignatures)(signatures, tier).signed)
        return null;
    return { id, name: data.name || id, tier, requires_founder_approval: (0, exports.approvalRequired)(data),
        support_offerings: Array.isArray(data.support_offerings) ? data.support_offerings.filter((s) => typeof s === 'string') : [] };
}
async function validRoute(db, sender, receiver, eco, tx) {
    const [from, to] = await Promise.all([eligiblePartner(db, sender, eco, tx), eligiblePartner(db, receiver, eco, tx)]);
    return from?.tier === 'member' && !!to;
}
async function canSendFor(db, uid, org, eco) {
    if (!(0, exports.validId)(org) || !(0, exports.validId)(eco))
        return false;
    const p = (await db.doc('people/' + uid).get()).data();
    if (!p || (p.status && p.status !== 'active'))
        return false;
    if (p.system_role === 'platform_admin' && (p.organization_id || p.primary_organization_id) === org)
        return true;
    const ms = await db.collection('person_memberships').where('person_id', '==', uid).get();
    return ms.docs.some(m => m.get('status') === 'active' && m.get('organization_id') === org &&
        m.get('ecosystem_id') === eco && ['eso_admin', 'eso_staff', 'eso_coach'].includes(m.get('system_role')));
}
