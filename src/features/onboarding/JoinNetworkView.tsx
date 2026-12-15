import { membershipTierOf } from '../../domain/agreements/types';
import React from 'react';
import { PartnerOnboardingView } from './PartnerOnboardingView';
import type { Organization } from '../../domain/types';

type Props = Omit<React.ComponentProps<typeof PartnerOnboardingView>, 'organization' | 'onOpenIntegrationGuide'> & {
  organizations: Organization[];
  actingId: string;
  requestedId: string | null;
  loading: boolean;
  onChoose: (id: string) => void;
  onRetry: () => void;
  onOpenIntegrationGuide: (id: string) => void;
};

export function JoinNetworkView({ organizations, actingId, requestedId, loading, onChoose, onRetry, onOpenIntegrationGuide, ...props }: Props) {
  const { role, ecosystem, person } = props;
  const admin = role === 'platform_admin';
  if (!admin && !['eso_admin', 'eso_staff', 'eso_coach'].includes(role)) {
    return <p role="status">Only partner staff and platform administrators can review network agreements.</p>;
  }
  if (loading) return <p role="status">Loading partners in {ecosystem.name}…</p>;
  const partners = organizations.filter(org => org.id !== 'org_nexus_admin' && org.status !== 'archived'
    && org.roles.includes('eso') && org.ecosystem_ids.includes(ecosystem.id));
  const find = (id: string) => partners.find(org => org.id === id);
  // The URL can only select a partner for platform operators. A stale link
  // must never silently open the signing form for a different organization.
  const partner = admin && requestedId ? find(requestedId)
    : find(actingId) ?? (admin ? find(person.organization_id) : undefined);

  return <div className="mx-auto max-w-4xl space-y-5">
    {admin && partners.length > 0 && <label className="block text-sm font-semibold text-gray-800">
      Organization for these agreements
      <select className="mt-2 block w-full rounded-lg border bg-white p-3" value={partner?.id || ''}
        onChange={e => onChoose(e.target.value)}>
        <option value="" disabled>Choose a partner in {ecosystem.name}</option>
        {partners.sort((a,b) => a.name.localeCompare(b.name)).map(org =>
          <option key={org.id} value={org.id}>{org.name}</option>)}
      </select>
      <span className="mt-1 block font-normal text-gray-600">Sign only if you are authorized to represent this organization.</span>
    </label>}
    {partner ? <PartnerOnboardingView key={JSON.stringify([person.id, ecosystem.id, partner.id, membershipTierOf(partner), role])}
      {...props} onOpenWorkspace={admin ? undefined : props.onOpenWorkspace} organization={partner} onOpenIntegrationGuide={() => onOpenIntegrationGuide(partner.id)} />
      : <div role="status" className="rounded-lg border bg-white p-5">
          {admin && partners.length ? 'Select an organization above to review its agreements.'
            : <>No eligible partner was found for your account in {ecosystem.name}. Check the selected network or ask an administrator to review your organization link.
              <button className="mt-3 block rounded border px-3 py-2" onClick={onRetry}>Retry</button></>}
        </div>}
  </div>;
}
