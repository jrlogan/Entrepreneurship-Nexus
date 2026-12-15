import { membershipTierOf } from '../../domain/agreements/types';
import React, { useEffect, useMemo, useState } from 'react';
import type { Organization, Ecosystem, SystemRole } from '../../domain/types';
import { useRepos, useViewer } from '../../data/AppDataContext';
import { getFunctionsBaseUrl, getNexusEnvironment } from '../../services/httpFunctionClient';
import { ENVIRONMENTS } from '../../../functions/src/apiKeys/environment';
import { Card } from '../../shared/ui/Components';
import { buildEmbedSnippet, buildIntegrationBrief, SANDBOX, type IntegrationBriefInput } from './integrationBrief';

/**
 * Connect Your System — optional developer handoff.
 *
 * Shows where the partner stands (signed, key created, first people sent),
 * its identifiers, the consent block to paste into its signup form, and the
 * integration brief to hand to its developer or AI coding assistant — the
 * same brief as docs/partner-api/INTEGRATION_BRIEF.md, with this partner's
 * identifiers filled in.
 */

export interface IntegrationGuideViewProps {
  organization: Organization | null;
  ecosystem: Ecosystem;
  viewerRole: SystemRole;
  orgSignature: 'unknown' | 'signed' | 'unsigned';
  onOpenApiConsole: () => void;
  onOpenJoinNetwork: () => void;
}

const copy = async (text: string, onDone: () => void) => {
  try {
    await navigator.clipboard.writeText(text);
    onDone();
  } catch {
    // Clipboard can be unavailable (insecure context); the text is on screen.
  }
};

export const IntegrationGuideView = ({ organization, ecosystem, viewerRole, orgSignature, onOpenApiConsole, onOpenJoinNetwork }: IntegrationGuideViewProps) => {
  const repos = useRepos();
  const viewer = useViewer();
  const [keyCount, setKeyCount] = useState<number | null>(null);
  const [peopleSent, setPeopleSent] = useState<number | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [showBrief, setShowBrief] = useState(false);
  const partner = membershipTierOf(organization) === 'referral_partner';
  const isAdmin = viewerRole === 'eso_admin' || viewerRole === 'platform_admin';
  const environment = getNexusEnvironment();
  const environmentLabel = environment === 'local' ? 'the local emulator' : ENVIRONMENTS[environment].label;

  const input: IntegrationBriefInput | null = useMemo(() => organization ? {
    referralOnly: partner,
    orgId: organization.id,
    orgName: organization.name,
    ecosystemId: ecosystem.id,
    ecosystemName: ecosystem.name,
    functionsBaseUrl: getFunctionsBaseUrl(),
    appBaseUrl: window.location.origin,
  } : null, [organization, ecosystem, partner]);

  const brief = useMemo(() => (input ? buildIntegrationBrief(input) : ''), [input]);
  const snippet = useMemo(() => (input ? buildEmbedSnippet(input) : ''), [input]);

  useEffect(() => {
    if (!organization) return;
    let cancelled = false;
    setKeyCount(null);
    setPeopleSent(null);
    if (isAdmin) {
      repos.organizations.getApiKeys(organization.id)
        .then((keys) => { if (!cancelled) setKeyCount(keys.filter((k) => k.status === 'active').length); })
        .catch(() => { if (!cancelled) setKeyCount(null); });
    }
    // People this organization has pushed carry a reference it owns.
    if (!partner) repos.people.getAll(viewer)
      .then((people) => {
        if (!cancelled) setPeopleSent(people.filter((p) => (p.external_refs || []).some((r) => r.owner_org_id === organization.id)).length);
      })
      .catch(() => { if (!cancelled) setPeopleSent(null); });
    return () => { cancelled = true; };
  }, [repos, viewer, organization, isAdmin, partner]);

  if (!organization || !input) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-amber-900">
        Choose the organization you are acting for (top left) to see its integration guide.
      </div>
    );
  }

  const flash = (label: string) => { setCopied(label); window.setTimeout(() => setCopied(null), 2000); };

  const download = () => {
    const blob = new Blob([brief], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus-integration-${organization.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const steps: Array<{ label: string; done: boolean | null; detail: string; action?: { label: string; onClick: () => void } }> = [
    {
      label: 'Sign the network agreements',
      done: orgSignature === 'unknown' ? null : orgSignature === 'signed',
      detail: orgSignature === 'signed' ? 'Signed for this network.' : 'Required before using the partner API.',
      action: orgSignature === 'signed' ? undefined : { label: 'Review and sign', onClick: onOpenJoinNetwork },
    },
    {
      label: 'Create or reuse a partner key for referral or enrollment calls',
      done: isAdmin ? (keyCount === null ? null : keyCount > 0) : null,
      detail: isAdmin
        ? (keyCount ? `${keyCount} active key${keyCount === 1 ? '' : 's'}.` : 'Create one for the system you are connecting. It is shown once — store it as a secret.')
        : 'An admin of your organization creates API keys.',
      action: isAdmin && orgSignature === 'signed' ? { label: 'API Keys & Webhooks', onClick: onOpenApiConsole } : undefined,
    },
    ...(partner ? [] : [{
      label: 'If enrolling founders, verify consent and identity first',
      done: null,
      detail: 'Use the signup block below or hosted terms. Map stable IDs before sending individual records.',
    }, {
      label: 'Check records linked to your system',
      done: peopleSent === null ? null : peopleSent > 0,
      detail: peopleSent ? `${peopleSent} linked. Verify destination lookup and outgoing status in the sandbox.` : 'Optional for referral intake. Never bulk import your contacts.',
    }]),
    {
      label: 'Test an incoming introduction',
      done: null,
      detail: 'Use fictional sandbox records. Check the acceptance step and report an outcome back to the sender.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-[#8b1919]">{ecosystem.name}</p>
        <h1 className="mt-1 text-3xl font-bold text-gray-900">Connect {organization.name}</h1>
        <p className="mt-2 text-gray-700">
          {partner ? 'Referral partner · Connect your inbox to receive and answer approved introductions. No directory, enrollment, sending or coaching access.' :
            'Network member · A developer can add referral tools to your CRM. For one-way copies of approved session summaries, use a separate key from Coaching → CRM & export and run a connector on your server. Skip the partner key and enrollment steps for summary copies alone.'}
        </p>
        <button className="mt-2 underline" onClick={onOpenJoinNetwork}>Back to Setup &amp; guides</button>
      </div>

      <Card title="Where you are">
        <ol className="space-y-3">
          {steps.map((step, index) => (
            <li key={step.label} className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${step.done ? 'bg-emerald-600 text-white' : 'bg-gray-200 text-gray-700'}`}>
                  {step.done ? '✓' : index + 1}
                </span>
                <div>
                  <div className="font-medium text-gray-900">{step.label}</div>
                  <div className="text-sm text-gray-600">{step.detail}</div>
                </div>
              </div>
              {step.action && (
                <button type="button" onClick={step.action.onClick} className="shrink-0 rounded border border-[#8b1919] px-3 py-1.5 text-sm font-semibold text-[#8b1919] hover:bg-[#8b1919]/5">
                  {step.action.label}
                </button>
              )}
            </li>
          ))}
        </ol>
      </Card>

      {!partner && <a className="block font-semibold underline" href="https://github.com/jrlogan/Entrepreneurship-Nexus/blob/main/connectors/coaching/README.md" target="_blank" rel="noreferrer">Coaching connector setup and CiviCRM preview</a>}
      <Card title="Hand this to your developer or AI coding assistant">
        <p className="text-sm text-gray-700">
          Download the brief for your tier with your identifiers filled in. Have a developer implement and test the connection before using real records.
        </p>
        <p className="mt-2 text-sm text-gray-700">It contains no API key. Keep the key in a secret store; the brief tells the code to read it from <code>NEXUS_API_KEY</code>.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => void copy(brief, () => flash('brief'))} className="rounded-lg bg-[#8b1919] px-4 py-2 text-sm font-semibold text-white hover:bg-[#710a0a]">
            {copied === 'brief' ? 'Copied' : 'Copy the brief'}
          </button>
          <button type="button" onClick={download} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50">
            Download as Markdown
          </button>
          <button type="button" onClick={() => setShowBrief((v) => !v)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50" aria-expanded={showBrief}>
            {showBrief ? 'Hide' : 'Read it here'}
          </button>
        </div>
        {showBrief && (
          <pre className="mt-4 max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-lg border border-gray-200 bg-gray-50 p-4 text-xs leading-5 text-gray-800">{brief}</pre>
        )}
      </Card>

      <Card title={`Your identifiers — ${environmentLabel}`}>
        <p className="mb-3 text-sm text-gray-700">
          These values and your API key belong to {environmentLabel}. Use them together — a key from this environment is
          rejected by any other.
        </p>
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-[max-content_1fr]">
          {[
            ['API base URL', input.functionsBaseUrl],
            ['Organization ID (eso_org_id)', input.orgId],
            ['Network ID (ecosystem_id)', input.ecosystemId],
            ...(partner ? [] : [['Consent terms', `${input.functionsBaseUrl}/getConsentTerms`]]),
          ].map(([label, value]) => (
            <React.Fragment key={label}>
              <dt className="font-medium text-gray-600">{label}</dt>
              <dd className="flex min-w-0 items-center gap-2">
                <code className="truncate rounded bg-gray-100 px-2 py-0.5">{value}</code>
                <button type="button" onClick={() => void copy(value, () => flash(label))} className="shrink-0 text-xs font-semibold text-[#8b1919] hover:underline">
                  {copied === label ? 'Copied' : 'Copy'}
                </button>
              </dd>
            </React.Fragment>
          ))}
        </dl>
      </Card>

      {environment === 'sandbox' ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          You are in the <strong>sandbox</strong>: invented people only, purged periodically. When you go live, create a
          new organization ID and key in production at{' '}
          <code className="rounded bg-white px-1">{ENVIRONMENTS.production.appBaseUrl}</code> — sandbox values will not work there.
        </div>
      ) : (
        <Card title="Testing first? The sandbox is a separate environment" className="border-dashed">
          <p className="text-sm text-gray-700">
            The network runs a sandbox — a separate project with the same API, invented people only, purged periodically.
            <strong> Your identifiers and API key above do not work there</strong>: the sandbox has its own database, so you
            mint a separate organization ID and key for it. Develop and test there, then switch all four settings (base URL,
            network ID, organization ID, key) to the values above. The brief walks your developer or AI assistant through it.
          </p>
          <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-[max-content_1fr]">
            <dt className="font-medium text-gray-600">Sandbox API base URL</dt>
            <dd><code className="rounded bg-gray-100 px-2 py-0.5">{SANDBOX.functionsBaseUrl}</code></dd>
            <dt className="font-medium text-gray-600">Sandbox network ID</dt>
            <dd><code className="rounded bg-gray-100 px-2 py-0.5">{SANDBOX.ecosystemId}</code></dd>
            <dt className="font-medium text-gray-600">Sandbox org ID and key</dt>
            <dd className="text-gray-700">Mint your own with <code>provisionDemoAgency</code> — it needs an invite code from the network administrator, which is not published because the repository is public.</dd>
          </dl>
        </Card>
      )}

      {!partner && <Card title="The consent block for your signup form">
        <p className="text-sm text-gray-700">
          Paste this inside the form where entrepreneurs sign up for your programs. It adds one checkbox with a short
          summary in the network's own words and a link to the full terms — not an extra page — plus the two choices
          (directory on, details off) once they tick it, and hidden fields your server passes on when it sends the
          person. Joining the network stays optional and never blocks your own signup. Add{' '}
          <code className="rounded bg-gray-100 px-1">data-default-agreed="true"</code> to pre-tick it, or{' '}
          <code className="rounded bg-gray-100 px-1">data-layout="full"</code> for the long form with the terms inline.
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs">{snippet}</pre>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void copy(snippet, () => flash('snippet'))} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-800 hover:bg-gray-50">
            {copied === 'snippet' ? 'Copied' : 'Copy snippet'}
          </button>
          <a href="/consent?demo=1" target="_blank" rel="noreferrer" className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-800 hover:bg-gray-50">
            Preview what entrepreneurs see
          </a>
        </div>
      </Card>}
    </div>
  );
};
