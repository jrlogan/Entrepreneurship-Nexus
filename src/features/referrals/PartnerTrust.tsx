import React from 'react';
import { CONFIG } from '../../app/config';
import { membershipTierOf } from '../../domain/agreements/types';
import { signedInNetwork } from '../../domain/ecosystems/acrossNetworks';
import type { Organization } from '../../domain/types';
import { ENUMS } from '../../domain/standards/enums';

export const eligible = (o: Organization, eco?: string) =>
  o.id !== 'org_nexus_admin' && o.roles?.includes('eso') && (!o.status || o.status === 'active') &&
  (!eco || o.ecosystem_ids?.includes(eco)) &&
  (signedInNetwork(o, eco) === true || (CONFIG.IS_DEMO_MODE && o._compact_signed === undefined));

export const approval = (o: Organization) =>
  membershipTierOf(o) === 'referral_partner' || o.tax_status === 'for_profit' || o.requires_founder_approval === true;

const label = (o: Organization) => membershipTierOf(o) === 'member' ? 'Network member' : 'Referral partner';
export const destination = (o: Organization) => [
  o.name, label(o), approval(o) && 'Founder approval required',
  ...ENUMS.SupportNeed.filter(n => o.support_offerings?.includes(n.id)).map(n => n.label)
].filter(Boolean).join(' · ');

export function PartnerTrust({org}: {org: Organization}) {
  if (!org.roles?.includes('eso')) return null;
  const active = eligible(org);
  const color = !active ? 'bg-gray-100 text-gray-700' : membershipTierOf(org)==='member'
    ? 'bg-emerald-50 text-emerald-800' : 'bg-purple-50 text-purple-800';
  return <span className={'inline-block rounded px-2 py-1 text-xs font-medium '+color}>
    {active ? label(org) : 'Listed only · referrals unavailable'}
    {active && approval(org) && ' · Founder approval required'}
  </span>;
}
