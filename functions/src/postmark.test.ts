import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postmarkConfig, submitPostmark } from './postmark';

const staging = 'entrepreneurship-nexus-staging';
const message = { Subject: 'Test', TextBody: 'Test', HtmlBody: '<p>Test</p>' };

test('every staging project signal overrides a live key and redirect', () => {
  for (const source of [{ GCLOUD_PROJECT: staging }, { GOOGLE_CLOUD_PROJECT: staging },
    { FIREBASE_CONFIG: JSON.stringify({ projectId: staging }) }]) {
    const config = postmarkConfig({ POSTMARK_SERVER_TOKEN: 'live', POSTMARK_SAFE_MODE_REDIRECT: 'ops@example.com', ...source });
    assert.equal(config.serverToken, 'POSTMARK_API_TEST');
    assert.equal(config.redirect, undefined);
  }
  assert.equal(postmarkConfig({ GCLOUD_PROJECT: 'entrepreneurship-nexus', POSTMARK_SERVER_TOKEN: 'live' }).test, false);
  assert.equal(postmarkConfig({}).serverToken, undefined);
});

test('staging validates against a synthetic envelope and rejects malformed acknowledgements', async t => {
  const original = process.env.GCLOUD_PROJECT;
  process.env.GCLOUD_PROJECT = staging;
  t.after(() => {
    if (original === undefined) delete process.env.GCLOUD_PROJECT;
    else process.env.GCLOUD_PROJECT = original;
  });
  let reply: object = { ErrorCode: 0, MessageID: 'job' };
  const mock = t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get('X-Postmark-Server-Token'), 'POSTMARK_API_TEST');
    assert.equal(JSON.parse(String(init.body)).To, 'nexus-validation@example.com');
    assert.equal(JSON.parse(String(init.body)).TrackOpens, false);
    assert.equal(JSON.parse(String(init.body)).TrackLinks, 'None');
    return Response.json(reply);
  });
  assert.equal((await submitPostmark('person@example.com', message)).status, 'validated');
  await assert.rejects(submitPostmark('a@example.com,b@example.com', message));
  assert.equal(mock.mock.callCount(), 1);
  for (reply of [{}, { ErrorCode: 1, MessageID: 'job' }]) await assert.rejects(submitPostmark('person@example.com', message));
});
