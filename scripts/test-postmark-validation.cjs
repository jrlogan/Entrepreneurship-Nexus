// Run only under the local Functions and Firestore emulators with Postmark's test key.
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const fromFunctions = createRequire(require.resolve('../functions/package.json'));
const { initializeApp } = fromFunctions('firebase-admin/app');
const { getFirestore } = fromFunctions('firebase-admin/firestore');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

async function run() {
  assert.ok(['127.0.0.1:58080', '0.0.0.0:58080', 'localhost:58080'].includes(process.env.FIRESTORE_EMULATOR_HOST));
  assert.equal(process.env.POSTMARK_SERVER_TOKEN, 'POSTMARK_API_TEST');
  const db = getFirestore(initializeApp({ projectId: 'entrepreneurship-nexus-local' }));
  const id = randomUUID();
  const email = id + '@example.com';
  const request = db.collection('introduction_requests').doc();
  const profile = db.collection('network_profiles').doc(id);
  await request.create({ status: 'awaiting_founder', row: { referring_org_id: id }, email, expires: Date.now() + 60000 });
  await db.collection('people').doc(id).create({
    system_role: 'entrepreneur', email, first_name: 'Test', ecosystem_id: 'sandbox', created_by_org_id: id,
  });
  for (let i = 0; i < 90; i++) {
    const [req, person] = await db.getAll(request, profile);
    const notice = person.get('consent_notices')?.['sandbox__' + id];
    if (req.get('notification') === 'validated' && notice?.validated) {
      assert.equal(notice.delivered, false);
      assert.equal(notice.sent_at, null);
      assert.equal(req.get('status'), 'awaiting_founder');
      assert.equal((await db.collection('referrals').doc(request.id).get()).exists, false);
      console.log('Postmark validated founder approval and consent. No delivery or referral publication.');
      return;
    }
    await delay(1000);
  }
  throw new Error('Postmark validation did not complete. Check emulator logs.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
