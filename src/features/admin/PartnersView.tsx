import { PartnerActions } from './PartnerActions';
import { PilotPanel } from './PilotPanel';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Ecosystem, Organization, SystemRole } from '../../domain/types';
import { AGREEMENT_VERSIONS, MEMBERSHIP_TIER_LABELS, membershipTierOf, requiredAgreementsFor, type MembershipTier, type OrgAgreementAcceptance } from '../../domain/agreements/types';
import { classifySignature } from '../../domain/agreements/orgEnforcement';
import { FirebaseOrgAgreementsRepo } from '../../data/repos/firebase/orgAgreements';
import { useRepos } from '../../data/AppDataContext';
import { callHttpFunction } from '../../services/httpFunctionClient';
import { isFirebaseEnabled } from '../../services/firebaseApp';
import { Card, FORM_INPUT_CLASS, FORM_LABEL_CLASS } from '../../shared/ui/Components';
import { CONFIG } from '../../app/config';

const orgAgreementsRepo = new FirebaseOrgAgreementsRepo();

/**
 * Partners — the network operator's view of who has joined.
 *
 * Invite a new partner organization (creates the organization and an admin invite
 * for its contact), and see where each partner is: invited, signed, connected.
 * Joining itself is done by the partner's admin (PartnerOnboardingView).
 */

type PartnerStatus = { signedCount: number; signedAt: string | null };

const emptyForm = { name: '', website: '', contactName: '', contactEmail: '', tier: 'referral_partner' as MembershipTier, taxStatus: 'other' as Organization['tax_status'] };

export const PartnersView = ({
  organizations,
  ecosystem,
  viewerRole,
  onSelectOrganization,
  onRefresh,
}: {
  organizations: Organization[];
  ecosystem: Ecosystem;
  viewerRole: SystemRole;
  onSelectOrganization: (orgId: string) => void;
  onRefresh: () => void;
}) => {
  const repos = useRepos();
  const isDemo = CONFIG.IS_DEMO_MODE || !isFirebaseEnabled();
  const partners = useMemo(
    () => organizations
      .filter((o) => (o.roles || []).includes('eso') && (o.ecosystem_ids || []).includes(ecosystem.id) && o.id !== 'org_nexus_admin')
      .sort((a, b) => a.name.localeCompare(b.name)),
    [organizations, ecosystem.id]
  );
  const [statuses, setStatuses] = useState<Record<string, PartnerStatus>>({});
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);

  type Outreach = { metrics?: Record<string, { received: number; accepted: number; pending: number; overdue: number;
    contacts: number; previous: number; attempts: number; waiting: number }>; paused: string[]; reports: Record<string, number> };
  const [outreach, setOutreach] = useState<Outreach | null>(null);
  const [outreachError, setOutreachError] = useState('');
  const [saving, setSaving] = useState(false);
  const manageOutreach = useCallback(async (org_id?: string, paused?: boolean) => {
    if (viewerRole !== 'platform_admin') return;
    setSaving(true);
    setOutreachError('');
    try {
      if (isDemo) {
        setOutreach(prev => ({ reports: {}, paused: paused && org_id ? [...(prev?.paused || []), org_id] : (prev?.paused || []).filter(id => id !== org_id) }));
      } else {
        setOutreach(await callHttpFunction<object, Outreach>('manageOutreach', { org_id, paused, ecosystem_id: ecosystem.id }));
      }
    } catch {
      setOutreachError('Could not verify email permissions. Refresh before making another change.');
    } finally { setSaving(false); }
  }, [isDemo, viewerRole, ecosystem.id]);
  useEffect(() => { void manageOutreach(); }, [manageOutreach]);

  const loadStatuses = useCallback(async () => {
    if (isDemo) return;
    const entries = await Promise.all(partners.map(async (org) => {
      const sigs: OrgAgreementAcceptance[] = await orgAgreementsRepo.getForOrg(org.id, ecosystem.id).catch(() => []);
      const required = requiredAgreementsFor(membershipTierOf(org));
      const current = required
        .map((type) => sigs.find((s) => s.agreement_type === type))
        .filter((s, i) => classifySignature(s, AGREEMENT_VERSIONS[required[i]]) === 'signed');
      const signedAt = current.length === required.length
        ? current.map((s) => s!.signed_at).sort().pop() || null
        : null;
      return [org.id, { signedCount: current.length, signedAt }] as const;
    }));
    setStatuses(Object.fromEntries(entries));
  }, [isDemo, partners, ecosystem.id]);

  useEffect(() => { void loadStatuses(); }, [loadStatuses]);

  const invite = async () => {
    setError('');
    setInviteUrl(null);
    if (!form.name.trim() || !form.contactEmail.trim()) {
      setError('Organization name and contact email are required.');
      return;
    }
    if (partners.some(o=>o.name.trim().toLowerCase()===form.name.trim().toLowerCase())) {
      setError('This organization is already listed. Open Onboarding & access below.');
      return;
    }
    setBusy(true);
    try {
      const orgId = `org_${form.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}_${Date.now().toString(36)}`;
      const website = form.website.trim();
      await repos.organizations.add({
        id: orgId,
        name: form.name.trim(),
        description: '',
        url: website ? (website.startsWith('http') ? website : `https://${website}`) : undefined,
        email: form.contactEmail.trim().toLowerCase(),
        tax_status: form.taxStatus,
        membership_tier: form.tier,
        roles: ['eso'],
        classification: { industry_tags: [] },
        external_refs: [],
        managed_by_ids: [],
        operational_visibility: 'restricted',
        authorized_eso_ids: [],
        version: 1,
        ecosystem_ids: [ecosystem.id],
      } as Organization);
      if (!isDemo) {
        const result = await callHttpFunction<Record<string, string>, { invite_url: string; email_status?: string }>('createInvite', {
          email: form.contactEmail.trim().toLowerCase(),
          invited_role: 'eso_admin',
          organization_id: orgId,
          ecosystem_id: ecosystem.id,
          note: form.tier === 'referral_partner'
            ? `${form.contactName.trim() ? `${form.contactName.trim()}, you` : 'You'} are invited to receive referrals from ${ecosystem.name} as a referral partner. Sign in and review both agreements in Setup & guides. Once signed, choose Use Nexus to answer approved introductions in Referrals. No CRM connection is required.`
            : `${form.contactName.trim() ? `${form.contactName.trim()}, you` : 'You'} are invited to join ${ecosystem.name} on behalf of ${form.name.trim()}. Sign in and review the agreements in Setup & guides. Once signed, choose Use Nexus to send and receive referrals. You can connect a CRM later.`,
        });
        setInviteUrl(result.invite_url);
        if (result.email_status !== 'sent') setError('Email status — '+(result.email_status || 'unconfirmed')+'.');
      } else {
        setInviteUrl(`${window.location.origin}/?invite=demo`);
      }
      setForm(emptyForm);
      onRefresh();
    } catch (e: any) {
      setError(e?.message || 'Could not invite this partner.');
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = (org: Organization) => {
    if (isDemo) return { text: 'Demo', tone: 'bg-gray-100 text-gray-700' };
    const s = statuses[org.id];
    if (!s) return { text: 'Checking…', tone: 'bg-gray-100 text-gray-600' };
    const total = requiredAgreementsFor(membershipTierOf(org)).length;
    if (s.signedCount === total) return { text: `Signed ${s.signedAt ? new Date(s.signedAt).toLocaleDateString() : ''}`, tone: 'bg-emerald-100 text-emerald-800' };
    if (s.signedCount > 0) return { text: `${s.signedCount} of ${total} signed`, tone: 'bg-amber-100 text-amber-800' };
    return { text: 'Agreements pending', tone: 'bg-rose-100 text-rose-800' };
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-800">Partners in {ecosystem.name}</h2>
        <p className="mt-1 text-sm text-gray-600">
          For an existing organization, open Onboarding &amp; access below. Its authorized admin signs the agreements.
          Members can send referrals. Referral partners receive only founder-approved introductions. Integration is optional.
        </p>
      </div>
      {!isDemo && viewerRole === 'platform_admin' && <PilotPanel partners={partners}/>}

      <Card title="Invite a new partner organization">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={FORM_LABEL_CLASS}>Organization name</label>
            <input className={FORM_INPUT_CLASS} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className={FORM_LABEL_CLASS}>Website</label>
            <input className={FORM_INPUT_CLASS} placeholder="example.org" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            <p className="mt-1 text-xs text-gray-500">Used to check where their signup flow may send founders back to after the consent page.</p>
          </div>
          <div>
            <label className={FORM_LABEL_CLASS}>Contact name</label>
            <input className={FORM_INPUT_CLASS} value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
          </div>
          <div>
            <label className={FORM_LABEL_CLASS}>Contact email — becomes the organization's admin</label>
            <input className={FORM_INPUT_CLASS} type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className={FORM_LABEL_CLASS}>Organization type
              <select className={FORM_INPUT_CLASS} value={form.taxStatus} onChange={e => setForm({ ...form, taxStatus: e.target.value as Organization['tax_status'] })}>
                <option value="other">Other or unknown</option><option value="for_profit">For profit</option>
                <option value="non_profit">Nonprofit</option><option value="government">Government</option>
              </select>
            </label>
            <p className="mt-3 text-sm text-gray-700">Start with referral access. Grant full membership only after reviewing the partner’s need for directory access and its outreach practices. Neither tier permits marketing.</p>
            <label className={FORM_LABEL_CLASS}>How they take part</label>
            <div className="mt-1 grid gap-2 sm:grid-cols-2">
              {(['member', 'referral_partner'] as MembershipTier[]).map((tier) => (
                <label key={tier} className={`flex cursor-pointer items-start gap-2 rounded border p-3 text-sm ${form.tier === tier ? 'border-[#8b1919] bg-red-50' : 'border-gray-200 bg-white'}`}>
                  <input type="radio" name="tier" className="mt-0.5 accent-[#8b1919]" checked={form.tier === tier} onChange={() => setForm({ ...form, tier })} />
                  <span>
                    <span className="font-semibold text-gray-900">{MEMBERSHIP_TIER_LABELS[tier]}</span>
                    <span className="block text-xs text-gray-600">
                      {tier === 'member'
                        ? 'Signs the membership terms, the compact and the data agreement. Sees the directory and the fact of partners\u2019 activity for the entrepreneurs it works with; can connect its system.'
                        : 'Signs the referral partner terms and the data agreement. Receives referrals and sees only the people referred to it, once accepted \u2014 nothing else. For providers such as law firms, accountants or agencies.'}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>
        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
        {inviteUrl && (
          <div className="mt-3 rounded border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            Invitation created{isDemo ? ' (demo — not sent)' : ''}. Use this link only with the intended admin who requested access.
            <div className="mt-1 break-all font-mono text-xs">{inviteUrl}</div>
          </div>
        )}
        <button
          type="button"
          disabled={busy || !['platform_admin', 'ecosystem_manager'].includes(viewerRole)}
          onClick={() => void invite()}
          className="mt-4 rounded-lg bg-[#8b1919] px-4 py-2 text-sm font-semibold text-white hover:bg-[#710a0a] disabled:opacity-40"
        >
          {busy ? 'Inviting…' : 'Create organization and invite its admin'}
        </button>
      </Card>

      <Card title={`Partner organizations (${partners.length})`}>
        {outreachError && <p role="alert" className="text-sm text-red-700">{outreachError}</p>}
        {outreach && viewerRole === 'platform_admin' && <p className="mb-2 text-sm text-gray-600">
          Contact disclosures count one per founder per UTC day in this network. Reports (30 days) and optional email attempts (24 hours) span all networks. Pausing optional email applies across all networks. Privacy notices and operational messages continue.
        </p>}
        {partners.length === 0 ? (
          <p className="text-sm text-gray-500">No partners yet. Invite the first one above.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {partners.map((org) => {
              const status = statusLabel(org);
              const m = outreach?.metrics?.[org.id];
              return (
                <li key={org.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <button type="button" onClick={() => onSelectOrganization(org.id)} className="text-left">
                    <div className="font-medium text-gray-900 hover:underline">{org.name}</div>
                    <div className="text-xs text-gray-500">{org.url || org.email || org.id}</div>
                  </button>
                  {m && viewerRole === 'platform_admin' && <div className="text-xs leading-5 text-gray-600">
                    <p>{m.accepted} of {m.received} incoming accepted · {m.pending} pending · <span className={m.overdue ? 'font-semibold text-amber-800' : ''}>{m.overdue} over 7 days</span></p>
                    <p>{m.waiting} awaiting founders · {m.attempts} optional email attempts</p>
                    <p className={m.contacts >= 10 && m.contacts >= m.previous * 2 ? 'font-semibold text-amber-800' : ''}>
                      {m.contacts} contact disclosures in 7 days · {m.previous} previous week
                    </p>
                  </div>}
                  <span className="flex flex-wrap items-center gap-2">
                    {outreach && viewerRole === 'platform_admin' && <>
                      <span className={outreach.reports[org.id] ? 'text-sm font-semibold text-red-700' : 'text-xs text-gray-500'}>
                        Reports · {outreach.reports[org.id] || 0}
                      </span>
                      <button type="button" className="rounded border px-3 py-1 text-sm" disabled={saving || !!outreachError}
                        onClick={() => void manageOutreach(org.id, !outreach.paused.includes(org.id))}>
                        {outreach.paused.includes(org.id) ? 'Resume optional email' : 'Pause optional email'}
                      </button>
                    </>}
                    {membershipTierOf(org) === 'member' && <span className="text-xs font-medium">Member tier</span>}
                    {membershipTierOf(org) === 'referral_partner' && (
                      <span className="rounded-full bg-purple-100 px-2.5 py-1 text-xs font-semibold text-purple-800">Referral partner</span>
                    )}
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.tone}`}>{status.text}</span>
                  </span>
                  {!isDemo && viewerRole==='platform_admin' && <PartnerActions org={org} eco={ecosystem.id} refresh={onRefresh} />}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
};
