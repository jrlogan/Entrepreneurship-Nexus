"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.paused = exports.control = void 0;
exports.integrationBlock = integrationBlock;
exports.integrationAllowed = integrationAllowed;
exports.staffPaused = staffPaused;
const orgSignatures_1 = require("./agreements/orgSignatures");
const control = (db, org) => db.collection('partner_controls').doc(org);
exports.control = control;
const paused = async (db, org) => !!org && (await (0, exports.control)(db, org).get()).get('suspended') === true;
exports.paused = paused;
// A key is organization-wide. Recheck the same agreements required at
// issuance, including for operations that do not specify a network.
async function integrationBlock(db, org) {
    if (!org)
        return 'unknown_partner';
    const [settings, record] = await db.getAll((0, exports.control)(db, org), db.collection('organizations').doc(org));
    if (!record.exists || ['archived', 'suspended', 'inactive'].includes(record.get('status')) ||
        settings.get('suspended') || settings.get('integration_paused'))
        return 'integration_suspended';
    const ids = (record.get('ecosystem_ids') || []);
    if (!ids.length)
        return 'agreements_required';
    const statuses = await Promise.all(ids.map(id => (0, orgSignatures_1.getOrgSignatureStatus)(db, org, id)));
    return statuses.every(s => s.signed) ? null : 'agreements_required';
}
async function integrationAllowed(db, org, res) {
    const reason = await integrationBlock(db, org);
    if (!reason)
        return true;
    res.status(403).json({ reason, error: reason === 'agreements_required'
            ? 'An organization admin must sign the current agreements in each network. Keep your existing key.'
            : 'Partner integration is paused. Contact the network administrator.' });
    return false;
}
async function staffPaused(db, uid) {
    const user = await db.collection('people').doc(uid).get();
    return ['eso_admin', 'eso_staff', 'eso_coach'].includes(user.get('system_role')) &&
        (0, exports.paused)(db, user.get('organization_id') || user.get('primary_organization_id'));
}
