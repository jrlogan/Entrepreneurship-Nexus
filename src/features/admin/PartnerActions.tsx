import React, { useState } from 'react';
import { useRepos } from '../../data/AppDataContext';
import { membershipTierOf } from '../../domain/agreements/types';
import { ENUMS } from '../../domain/standards/enums';
import type { Organization } from '../../domain/types';
import { callHttpFunction } from '../../services/httpFunctionClient';

type Contacts = { admins: string[]; pending: {email:string; expired:boolean}[] };
export function PartnerActions({org, eco, refresh}: {org: Organization; eco: string; refresh: () => void}) {
  const repos = useRepos();
  const [contacts,setContacts] = useState<Contacts>();
  const [email,setEmail] = useState('');
  const [services,setServices] = useState<string[]>(org.support_offerings || []);
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const previous = membershipTierOf(org);
  const value = previous === 'member' ? 'referral_partner' : 'member';
  const address = email.trim().toLowerCase();
  const reminder = contacts?.admins.includes(address);
  const scope = {id:org.id,ecosystem_id:eco};
  async function run(task:()=>Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await task(); }
    catch(e) { setMessage(e instanceof Error ? e.message : 'Could not save. Please refresh.'); }
    finally { setBusy(false); }
  }
  async function load() {
    const data = await callHttpFunction<object,Contacts>('pilotAdmin',{...scope,action:'contacts'});
    setContacts(data);
    setEmail(data.admins[0] || data.pending[0]?.email || '');
  }
  async function send() {
    if (!reminder && !window.confirm('Grant '+address+' administrator access to '+org.name+' when they accept this invitation?')) return;
    const result = await callHttpFunction<object,{email_status?:string}>('createInvite',{
      organization_id:org.id,ecosystem_id:eco,invited_role:'eso_admin',email:address,onboarding:true,reminder:!!reminder,
    });
    setMessage('Email status — '+(result.email_status || 'unconfirmed')+'.');
    setContacts(undefined);
  }
  async function changeTier() {
    if (!window.confirm('Change '+org.name+' across all networks? Referrals and API access pause until the new terms are signed. Members can send referrals and see consenting founders. Referral partners can only receive approved introductions.')) return;
    await callHttpFunction('pilotAdmin',{...scope,action:'tier',previous,value});
    repos.networkView.invalidate();
    setMessage('Tier changed. Ask an administrator to sign the new terms.');
    refresh();
  }
  async function save() {
    await repos.organizations.update(org.id,{support_offerings:services as Organization['support_offerings']});
    setMessage('Services saved.');
    refresh();
  }
  const button = 'rounded border bg-white px-3 py-2 text-indigo-800 disabled:opacity-50';
  return <details className="w-full text-sm" onToggle={e=>{if(e.currentTarget.open && !contacts && !busy) void run(load);}}>
    <summary className="cursor-pointer font-medium text-indigo-700">Onboarding &amp; access</summary>
    <fieldset disabled={busy} className="my-2 space-y-3 rounded-lg bg-slate-50 p-4">
      {contacts ? <>
        <p>Choose an administrator for an agreement reminder, or invite a verified representative to administer this organization.</p>
        {contacts.admins.map(a=><button className={button} key={a} onClick={()=>setEmail(a)}>{a} · admin</button>)}
        {contacts.pending.map((p,i)=><button className={button} key={i} onClick={()=>setEmail(p.email)}>{p.email} · {p.expired?'expired':'pending'}</button>)}
        <div className="flex flex-wrap gap-2">
          <input type="email" aria-label="Administrator work email" className="grow rounded border p-2" value={email} onChange={e=>setEmail(e.target.value)} />
          <button className={button} disabled={!address} onClick={()=>void run(send)}>{reminder?'Send agreement reminder':'Send admin invitation'}</button>
        </div>
      </> : <button className={button} onClick={()=>void run(load)}>Load administrators</button>}
      <p className="font-medium">Confirmed services for referral matching</p>
      <div className="grid gap-2 sm:grid-cols-2">{ENUMS.SupportNeed.map(n=><label key={n.id}>
        <input type="checkbox" checked={services.includes(n.id)} onChange={e=>setServices(e.target.checked?[...services,n.id]:services.filter(s=>s!==n.id))}/> {n.label}
      </label>)}</div>
      <div className="flex flex-wrap justify-between gap-2">
        <button className={button} onClick={()=>void run(save)}>Save services</button>
        <button className={button} onClick={()=>void run(changeTier)}>{value==='member'?'Promote to network member':'Change to referral partner'}</button>
      </div>
    </fieldset>
    <p role="status">{busy?'Working…':message}</p>
  </details>;
}
