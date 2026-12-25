"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sandboxSignatures = exports.getOrgSignatureStatus = exports.evaluateOrgSignatures = void 0;
const content_1 = require("./content");
/** Pure: classify signature docs against the versions required for the organization's tier. */
const evaluateOrgSignatures = (signatures, tier = 'member') => {
    const missing = (0, content_1.requiredAgreementsFor)(tier).filter((type) => !signatures.some((sig) => sig.agreement_type === type && sig.version === content_1.AGREEMENT_VERSIONS[type] && !sig.revoked_at));
    return { signed: missing.length === 0, missing: [...missing], tier };
};
exports.evaluateOrgSignatures = evaluateOrgSignatures;
const getOrgSignatureStatus = async (db, orgId, ecosystemId) => {
    const tier = (0, content_1.membershipTierOf)((await db.collection('organizations').doc(orgId).get()).data());
    const refs = (0, content_1.requiredAgreementsFor)(tier).map((type) => db.collection('org_agreement_acceptances').doc(`${orgId}_${ecosystemId}_${type}`));
    const snaps = await db.getAll(...refs);
    return (0, exports.evaluateOrgSignatures)(snaps.filter((snap) => snap.exists && snap.get("org_id") === orgId && snap.get("ecosystem_id") === ecosystemId && snap.id === `${orgId}_${ecosystemId}_${snap.get("agreement_type")}`).map((snap) => snap.data() || {}), tier);
};
exports.getOrgSignatureStatus = getOrgSignatureStatus;
/**
 * Stand-in signatures for a self-provisioned sandbox organization, at the
 * current versions. Nobody agreed to anything: `signed_by_role: 'sandbox'`
 * says so, and the only caller refuses to run in production.
 */
const sandboxSignatures = (orgId, ecosystemId, now) => Promise.all((0, content_1.requiredAgreementsFor)('member').map(async (type) => ({
    id: `${orgId}_${ecosystemId}_${type}`,
    org_id: orgId,
    ecosystem_id: ecosystemId,
    agreement_type: type,
    version: content_1.AGREEMENT_VERSIONS[type],
    text_hash: await (0, content_1.computeTextHash)((0, content_1.getContent)(type)),
    signed_by_uid: 'sandbox',
    signed_by_person_id: 'sandbox',
    signed_by_name: 'Sandbox (automatic)',
    signed_by_role: 'sandbox',
    signed_at: now,
})));
exports.sandboxSignatures = sandboxSignatures;
