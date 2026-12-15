import React, { useEffect, useState } from 'react';
import type { Organization } from '../../domain/types';
import { callHttpFunction } from '../../services/httpFunctionClient';

type Snapshot = {
  metrics: Record<string,number>;
  mail_paused: boolean;
  suspended: string[];
  integration_paused: string[];
  cases: { id:string; org:string; status:string; date:string; owner:string }[];
};

export function PilotPanel({partners}:{partners:Organization[]}) {
  const [data,setData] = useState<Snapshot>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  const [closed,setClosed] = useState(false);
  async function run(action?:string,id?:string,value?:boolean) {
    setBusy(true);
    setError(false);
    try {
      setData(await callHttpFunction<object,Snapshot>('pilotAdmin',{action,id,value}));
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  useEffect(()=>{ void run(); },[]);
  const button = 'rounded border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-gray-100 disabled:opacity-50';
  const toggle = (action:string,label:string,active:boolean,org?:Organization) => {
    const text = (active?'Resume ':'Pause ')+label;
    return <button className={button+(active?' text-red-800 border-red-400':'')} disabled={busy || error}
      onClick={()=>{ if(window.confirm(text+' for '+(org?.name || 'all networks')+'?')) void run(action,org?.id,!active); }}>{text}</button>;
  };
  return <section className="space-y-4 rounded-xl border bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-lg font-bold">Pilot overview · All networks · Last 7 days</h3>
      <button className={button} disabled={busy} onClick={()=>void run()}>{busy?'Checking…':'Refresh'}</button>
    </div>
    {error && <p role="alert">Could not verify settings. Refresh before making another change.</p>}
    {data && <>
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {Object.entries(data.metrics).map(([label,count])=><div key={label} className="rounded bg-slate-50 p-3">
          <dt className="text-sm text-slate-600">{label}</dt><dd className="text-xl font-bold">{count}</dd></div>)}
      </dl>
      <details open={data.mail_paused || undefined}>
        <summary className="cursor-pointer font-semibold">Emergency controls {data.mail_paused && '· All Postmark email paused'}</summary>
        <p className="my-2 text-sm">The global pause includes approval emails and pilot reports. Firebase sign-in emails are separate. Pausing organization access also stops integrations. Keys are retained.</p>
        {toggle('mail_paused','Postmark email',data.mail_paused)}
        {partners.filter(p=>p.status!=='archived').map(p=><div key={p.id} className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
          <strong className="mr-auto text-sm">{p.name}</strong>
          {toggle('integration_paused','integrations',data.integration_paused.includes(p.id),p)}
          {toggle('suspended','organization access',data.suspended.includes(p.id),p)}
        </div>)}
      </details>
      <h4 className="font-semibold">Outreach reports · All dates</h4>
      <label className="text-sm"><input type="checkbox" checked={closed} onChange={e=>setClosed(e.target.checked)}/> Include resolved</label>
      {!data.cases.some(c=>c.status!=='resolved') && <p className="text-sm">No open reports.</p>}
      {data.cases.filter(c=>closed || c.status!=='resolved').map(c=><div key={c.id} className="flex flex-wrap items-center gap-2 border-t pt-2 text-sm">
        <span className="mr-auto">{partners.find(p=>p.id===c.org)?.name || c.org} · {new Date(c.date).toLocaleString()} · {c.status} · {c.owner}</span>
        {c.status!=='resolved' && <button className={button} disabled={busy || error} onClick={()=>void run('assign',c.id)}>Assign to me</button>}
        <button className={button} disabled={busy || error} onClick={()=>void run(c.status==='resolved'?'reopen':'resolve',c.id)}>{c.status==='resolved'?'Reopen':'Resolve'}</button>
      </div>)}
    </>}
  </section>;
}
