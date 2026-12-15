import { getOrgSignatureStatus } from './agreements/orgSignatures';

type DB = FirebaseFirestore.Firestore;
export const control = (db: DB, org: string) => db.collection('partner_controls').doc(org);
export const paused = async (db: DB, org: string | null | undefined) =>
  !!org && (await control(db, org).get()).get('suspended') === true;

// A key is organization-wide. Recheck the same agreements required at
// issuance, including for operations that do not specify a network.
export async function integrationBlock(db: DB, org: string) {
  if (!org) return 'unknown_partner';
  const [settings, record] = await db.getAll(control(db, org), db.collection('organizations').doc(org));
  if (!record.exists || ['archived','suspended','inactive'].includes(record.get('status')) ||
      settings.get('suspended') || settings.get('integration_paused')) return 'integration_suspended';
  const ids = (record.get('ecosystem_ids') || []) as string[];
  if (!ids.length) return 'agreements_required';
  const statuses = await Promise.all(ids.map(id => getOrgSignatureStatus(db, org, id)));
  return statuses.every(s => s.signed) ? null : 'agreements_required';
}

export async function integrationAllowed(db: DB, org: string, res: any) {
  const reason = await integrationBlock(db, org);
  if (!reason) return true;
  res.status(403).json({ reason, error: reason === 'agreements_required'
    ? 'An organization admin must sign the current agreements in each network. Keep your existing key.'
    : 'Partner integration is paused. Contact the network administrator.' });
  return false;
}

export async function staffPaused(db: DB, uid: string) {
  const user = await db.collection('people').doc(uid).get();
  return ['eso_admin','eso_staff','eso_coach'].includes(user.get('system_role')) &&
    paused(db, user.get('organization_id') || user.get('primary_organization_id'));
}
