import React, { useState } from 'react';
import { CONFIG } from '../../app/config';
import type { Organization, Referral } from '../../domain/types';
import { callHttpFunction } from '../../services/httpFunctionClient';
import { approval, destination, eligible } from './PartnerTrust';

type Check = { check_id:string; subject:string; to:string; bcc:string };
type Props = { org:string; eco:string; organizations:Organization[]; latest?:Referral; track:()=>void };

export function FirstReferral({org,eco,organizations,latest,track}:Props) {
  const [check,setCheck] = useState<Check>();
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const [recipient,setRecipient] = useState('');
  const [confirmed,setConfirmed] = useState(false);
  const partners = organizations.filter(o=>o.id!==org && eligible(o,eco) && !approval(o));
  const selected = partners.find(o=>o.id===recipient);
  async function test(id?:string) {
    setBusy(true);
    setMessage('');
    const payload = {organization_id:org,ecosystem_id:eco,check_id:id};
    try {
      if (!id) setCheck(await callHttpFunction<object,Check>('referralEmailCheck',payload));
      else {
        const {status} = await callHttpFunction<object,{status:string}>('referralEmailCheck',payload);
        setMessage(status==='received'?'Test received. No referral was created.':status==='expired'?'Test expired. Prepare a new one.':'Waiting for your email. Check again shortly.');
      }
    } catch(e) { setMessage(e instanceof Error ? e.message : 'Unable to check routing.'); }
    finally { setBusy(false); }
  }
  const button = 'rounded border border-indigo-200 bg-white px-3 py-2 font-medium text-indigo-800 disabled:opacity-50';
  return <section className="space-y-3 rounded-xl border bg-white p-5 text-sm text-slate-700">
    <h3 className="font-semibold text-slate-900">{latest?'Follow up on a referral':'Your first referral'}</h3>
    <ol className="list-decimal space-y-1 pl-5">
      <li>Confirm the founder wants an introduction to this specific partner.</li>
      <li>Use Quick Referral for an existing venture or the formal form to match services. Share only the request for help. Keep coaching notes private.</li>
      <li>When approval is required, the founder has seven days to respond. Delivered referrals appear in Outgoing. Open one to check the response and outcome.</li>
    </ol>
    {latest && <button className={button} onClick={track}>View latest · {organizations.find(o=>o.id===latest.receiving_org_id)?.name} · {latest.status}</button>}
    {!CONFIG.IS_DEMO_MODE && <details className="border-t pt-3">
      <summary className="cursor-pointer font-medium text-indigo-800">Test email tracking with BCC</summary>
      <div className="mt-3 space-y-3 break-words">
        <p>Send a test to yourself from your approved work inbox within 30 minutes. Leave the subject unchanged and include no founder information.</p>
        <button className={button} disabled={busy} onClick={()=>void test()}>{check?'Start a new test':'Prepare BCC test'}</button>
        {check && <>
          <p>To <strong>{check.to}</strong><br/>BCC <strong>{check.bcc}</strong><br/>Subject <strong>{check.subject}</strong></p>
          <a className="mr-3 text-indigo-700 underline" href={'mailto:'+encodeURIComponent(check.to)+'?bcc='+encodeURIComponent(check.bcc)+'&subject='+encodeURIComponent(check.subject)+'&body=Routing%20test'}>Open email draft</a>
          <button className={button} disabled={busy} onClick={()=>void test(check.check_id)}>Check receipt</button>
          <p>For a new introduction, put the member in To, one founder in CC and the tracking address in BCC. Email reaches recipients immediately. Use the app for partners requiring approval. Never BCC a follow-up.</p>
          <select className="w-full rounded border p-2" aria-label="Member for a new email introduction" value={recipient} onChange={e=>{setRecipient(e.target.value);setConfirmed(false);}}>
            <option value="">{partners.length?'Choose an eligible member for a footer':'No eligible email destinations'}</option>
            {partners.map(o=><option key={o.id} value={o.id}>{destination(o)}</option>)}
          </select>
          {selected && <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I have the founder’s permission for this introduction.</label>}
          {selected && confirmed && <p>Paste this footer at the end of your new introduction.<code className="block whitespace-pre-wrap bg-slate-50 p-3">{'--- NETWORK REFERRAL DATA ---\nreceiving_org: '+selected.name+'\nintro_contact_permission:\n- [x] on_file\n--- END NETWORK REFERRAL DATA ---'}</code></p>}
        </>}
        <p role="status">{message}</p>
      </div>
    </details>}
  </section>;
}
