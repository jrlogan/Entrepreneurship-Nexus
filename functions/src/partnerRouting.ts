import { membershipTierOf, requiredAgreementsFor } from './agreements/content';
import { evaluateOrgSignatures } from './agreements/orgSignatures';

type DB = FirebaseFirestore.Firestore;
type Tx = FirebaseFirestore.Transaction;
type Row = FirebaseFirestore.DocumentData;
export const validId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,160}$/.test(id);
export const approvalRequired = (o: Row) => o.requires_founder_approval === true ||
  o.tax_status === 'for_profit' || membershipTierOf(o) === 'referral_partner';

export async function eligiblePartner(db:DB, id:string, eco:string, tx?:Tx) {
  if (!validId(id) || !validId(eco) || id === 'org_nexus_admin') return null;
  const read = (ref:FirebaseFirestore.DocumentReference) => tx ? tx.get(ref) : ref.get();
  const [org, controls] = await Promise.all([read(db.doc('organizations/'+id)),read(db.doc('partner_controls/'+id))]);
  const data = org.data();
  if (!data || !data.roles?.includes('eso') || (data.status && data.status !== 'active') ||
    !data.ecosystem_ids?.includes(eco) || controls.get('suspended')) return null;
  const tier = membershipTierOf(data);
  const signatures = await Promise.all(requiredAgreementsFor(tier).map(async type => {
    const sig = (await read(db.doc('org_agreement_acceptances/'+id+'_'+eco+'_'+type))).data();
    return sig?.org_id === id && sig.ecosystem_id === eco && sig.agreement_type === type ? sig : {};
  }));
  if (!evaluateOrgSignatures(signatures,tier).signed) return null;
  return {id, name:data.name || id, tier, requires_founder_approval:approvalRequired(data),
    support_offerings: Array.isArray(data.support_offerings) ? data.support_offerings.filter((s:unknown)=>typeof s==='string') : []};
}

export async function validRoute(db:DB, sender:string, receiver:string, eco:string, tx?:Tx) {
  const [from,to] = await Promise.all([eligiblePartner(db,sender,eco,tx),eligiblePartner(db,receiver,eco,tx)]);
  return from?.tier === 'member' && !!to;
}

export async function canSendFor(db:DB, uid:string, org:string, eco:string) {
  if (!validId(org) || !validId(eco)) return false;
  const p = (await db.doc('people/'+uid).get()).data();
  if (!p || (p.status && p.status !== 'active')) return false;
  if (p.system_role === 'platform_admin' && (p.organization_id || p.primary_organization_id) === org) return true;
  const ms = await db.collection('person_memberships').where('person_id','==',uid).get();
  return ms.docs.some(m => m.get('status')==='active' && m.get('organization_id')===org &&
    m.get('ecosystem_id')===eco && ['eso_admin','eso_staff','eso_coach'].includes(m.get('system_role')));
}
