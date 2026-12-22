import { sendEmailVerification } from 'firebase/auth';
import React, { useEffect, useState } from 'react';
import { CONFIG } from '../../app/config';
import type { Organization } from '../../domain/types';
import { getFirebaseAuth, isFirebaseEnabled } from '../../services/firebaseApp';
import { callHttpFunction } from '../../services/httpFunctionClient';
import { Card } from '../../shared/ui/Components';

interface Trust {
  verified: boolean;
  blocked: string[];
  requests: { id: string; recipient: string; status: string; expires?: number; notes?: string }[];
  history: { org: string; at: number; via: string }[];
}

type Network = { id: string; name: string };

/** Introductions and contact history from every network the founder is in. */
export function TrustCenter({ organizations, networks }: { organizations: Organization[]; networks: Network[] }) {
  const [byNetwork, setByNetwork] = useState<Record<string, Trust>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const networkIds = networks.map(n => n.id).join('|');
  const networkOf = (o: Organization) => networks.find(n => o.ecosystem_ids?.includes(n.id));
  const partners = organizations.filter(o => o.roles?.includes('eso') && networkOf(o));
  const loaded = networks.filter(n => byNetwork[n.id]);
  const from = <T,>(pick: (t: Trust) => T[]) =>
    loaded.flatMap(n => pick(byNetwork[n.id]).map(row => ({ ...row, network: n })));
  // Verification and blocks belong to the person, so any network's answer has them.
  const state = loaded.length ? {
    verified: loaded.every(n => byNetwork[n.id].verified),
    blocked: byNetwork[loaded[0].id].blocked,
    requests: from(t => t.requests),
    history: from(t => t.history).sort((a, b) => b.at - a.at),
  } : undefined;
  const label = (n: Network) => networks.length > 1 && <span className="text-gray-600"> · {n.name}</span>;
  const demo = CONFIG.IS_DEMO_MODE || !isFirebaseEnabled();
  const load = (ecosystem: string, action?: string, id?: string) =>
    callHttpFunction<object, Trust>('trustCenter', { ecosystem_id: ecosystem, action, id });
  async function update(action?: string, id?: string, network?: Network) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (action && network) {
        const next = await load(network.id, action, id);
        setByNetwork(prev => Object.fromEntries(Object.entries({ ...prev, [network.id]: next })
          .map(([key, trust]) => [key, { ...trust, blocked: next.blocked }])));
      } else {
        const results = await Promise.allSettled(networks.map(n => load(n.id)));
        setByNetwork(Object.fromEntries(results.flatMap((r, i) => r.status === 'fulfilled' ? [[networks[i].id, r.value]] : [])));
        const failed = networks.filter((_, i) => results[i].status === 'rejected');
        if (failed.length) setError(`Could not load ${networks.length > 1 ? failed.map(n => n.name).join(' and ') : 'your choices'}. Try refreshing.`);
      }
      if (action) setMessage(({ block: 'Partner blocked.', restore: 'Partner unblocked.', report: 'Partner blocked and reported.',
        approve: 'Introduction approved.', decline: 'Introduction declined.' } as Record<string, string>)[action]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your choices. Try refreshing.');
    } finally { setBusy(false); }
  }
  useEffect(() => { if (!demo) void update(); }, [networkIds, demo]);
  async function verify() {
    const user = getFirebaseAuth()?.currentUser;
    if (!user || user.emailVerified) {
      setError('Check that your sign-in address matches your Nexus profile.');
      return;
    }
    setBusy(true);
    try {
      await sendEmailVerification(user);
      setMessage('Check your inbox, then refresh here after confirming your address.');
    } catch { setError('Could not send verification. Try again later.'); }
    finally { setBusy(false); }
  }
  const button = 'rounded border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50';
  const pending = state?.requests.filter(r => r.status === 'awaiting_founder') || [];
  return <Card title="Trust Center">
    <p className="text-sm text-gray-600">Choose who can contact you. Use Network Choices below to change your directory listing or leave a network.</p>
    {demo ? <p className="mt-3 text-sm">Introduction decisions and contact history are available in a connected account.</p> :
      <div className="mt-4 space-y-4">
        {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
        {message && <p role="status" className="text-sm font-medium text-green-800">{message}</p>}
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Introductions {state && '· ' + pending.length + ' waiting'}</h3>
          <button disabled={busy} className={button} onClick={() => update()}>{busy ? 'Updating…' : 'Refresh'}</button>
        </div>
        {pending.map(r => <div key={r.id} className="space-y-2 rounded-lg bg-indigo-50 p-4 text-sm">
          <strong>Allow an introduction to {r.recipient}?</strong>{label(r.network)}
          <p>They’ll receive your name, venture and this note. They can receive contact details after accepting. Marketing is prohibited.</p>
          <blockquote className="whitespace-pre-wrap break-words border-l-2 border-indigo-300 pl-3">{r.notes || 'No note supplied'}</blockquote>
          <p>Expires {new Date(r.expires!).toLocaleDateString()}</p>
          <div className="flex gap-2">
            <button disabled={busy} className="rounded bg-indigo-700 px-3 py-2 text-white" onClick={() => update('approve', r.id, r.network)}>Allow once</button>
            <button disabled={busy} className={button} onClick={() => update('decline', r.id, r.network)}>Decline</button>
          </div>
        </div>)}
        {state && !state.verified && <div className="space-y-2">
          <p className="text-sm">Verify your account email to review requests, history and partner controls.</p>
          <button disabled={busy} className={button} onClick={verify}>Send verification email</button>
        </div>}
        {state?.verified && <>
          <details>
            <summary className="cursor-pointer font-medium">Introduction decisions and contact history</summary>
            <p className="my-2 text-sm text-gray-600">The last 30 days show when Nexus supplied your contact details through partner views or API requests. Repeated requests are grouped by partner and UTC day.</p>
            {!state.history.length && <p className="text-sm">No recorded disclosures.</p>}
            {state.history.map(h => <p key={h.network.id + h.org + h.at} className="py-1 text-sm">{partners.find(o => o.id === h.org)?.name || h.org} · {h.via} · {new Date(h.at).toLocaleDateString()}{label(h.network)}</p>)}
            {state.requests.filter(r => r.status !== 'awaiting_founder').map(r => <p key={r.id} className="py-1 text-sm">{r.recipient} · Introduction {r.status}{label(r.network)}</p>)}
          </details>
          <details>
            <summary className="cursor-pointer font-medium">Partner controls · {partners.filter(p => state.blocked.includes(p.id)).length} blocked</summary>
            <p className="my-2 text-sm text-gray-600">Blocking stops optional Nexus email from this partner, new staff introductions and future sharing of your personal email through partner views across networks. It cannot recall information already received. Privacy and account notices continue.</p>

            {partners.map(p => {
              const blocked = state.blocked.includes(p.id);
              return <div key={p.id} className="flex flex-wrap items-center gap-2 border-t py-2">
                <span className="mr-auto text-sm">{p.name}</span>
                <button disabled={busy || !state.verified} className={button} onClick={() => update(blocked ? 'restore' : 'block', p.id, networkOf(p))}>{blocked ? 'Unblock' : 'Block'}</button>
                <button disabled={busy || !state.verified} className={button} onClick={() => update('report', p.id, networkOf(p))}>Report and block</button>
              </div>;
            })}
          </details>
        </>}
      </div>}
  </Card>;
}
