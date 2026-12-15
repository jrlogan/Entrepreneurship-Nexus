import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { changePilot, pilotSnapshot, spikes } from './pilot';
import { integrationBlock } from './pilotAccess';
import { AGREEMENT_VERSIONS, ORG_REQUIRED_AGREEMENTS } from './agreements/content';
import { reserveMail } from './outreach';

test('pilot controls, agreement renewal and aggregate reporting',async () => {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:58080';
  const db = getFirestore(initializeApp({projectId:'demo-pilot-'+Date.now()}));
  const org='test_partner';
  const ref = db.doc('organizations/'+org);
  await ref.set({roles:['eso'],status:'active',ecosystem_ids:['network']});
  const signature = (type:string) => db.doc('org_agreement_acceptances/'+org+'_network_'+type);
  for (const type of ORG_REQUIRED_AGREEMENTS) {
    await signature(type).set({org_id:org,ecosystem_id:'network',agreement_type:type,version:AGREEMENT_VERSIONS[type]});
  }
  const renew = signature('network_membership');
  await renew.update({version:'old'});
  assert.equal(await integrationBlock(db,org),'agreements_required');
  await renew.update({version:AGREEMENT_VERSIONS.network_membership});
  assert.equal(await integrationBlock(db,org),null);
  await renew.update({revoked_at:'today'});
  assert.equal(await integrationBlock(db,org),'agreements_required');
  await renew.update({revoked_at:null});
  for(const action of ['integration_paused','suspended','mail_paused']) {
    await changePilot(db,'admin',{action,id:org,value:true});
    if(action!=='mail_paused') assert.equal(await integrationBlock(db,org),'integration_suspended');
    if(action!=='integration_paused') assert.equal(await reserveMail(db,'test@example.com',org,'privacy_notice'),null);
    await changePilot(db,'admin',{action,id:org,value:false});
    assert.equal(await integrationBlock(db,org),null);
  }
  assert.equal(await changePilot(db,'admin',{action:'suspended',id:'a/b/c',value:true}),false);
  await db.doc('outreach_reports/report').set({org_id:org,reported_at:new Date(),status:'open'});
  await changePilot(db,'admin',{action:'assign',id:'report'});
  const data = await pilotSnapshot(db,'admin');
  assert.equal(data.cases[0].owner,'You');
  assert.equal(data.metrics.Reports,1);
  assert.equal(data.urgent,true);
  const now = Date.now();
  const records = Array(10).fill({org_id:org,at:now});
  assert.equal(spikes(records,now),1);
  assert.equal(spikes(records.slice(1),now),0);
  await db.terminate();
});
