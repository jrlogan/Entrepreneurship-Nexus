import test from 'node:test';
import assert from 'node:assert/strict';
import { pull } from './sync.mjs';
import { civiAdapter } from './civicrm.mjs';

const endpoint = 'https://nexus.example/coachingWorkspace?organization_id=a&ecosystem_id=e';
const base = 'https://crm.example/civicrm/ajax/api4/';
const config = { base, token: 'civi', source: 5, type: 32, personField: 'Profile.Nexus_ID' };
const session = {
  session_id: 's',
  person_id: 'p',
  sequence: 1,
  case_id: 'abc',
  date: '2026-12-10',
  minutes: 50,
  summary: 'Planning <meeting>',
  private_notes: 'never send',
  released_at: '2026-12-10T12:00:00Z',
};
const page = {
  schema: 'nexus.coaching.v1',
  organization_id: 'a',
  ecosystem_id: 'e',
  next: 1,
  has_more: false,
  sessions: [session],
};
const request = async (url, opts) => {
  assert.equal(url.searchParams.get('after'), '0');
  assert.equal(opts.headers.Authorization, 'Bearer feed');
  assert.equal(opts.redirect, 'error');
  return Response.json(page);
};
test('preview, create, restart after a lost checkpoint, avoid duplicate activities', async () => {
  const created = [];
  const adapter = civiAdapter(config, async (url, opts) => {
    assert.equal(opts.headers['X-Civi-Auth'], 'Bearer civi');
    assert.equal(opts.redirect, 'error');
    const params = JSON.parse(opts.body.get('params'));
    if (url.href === base + 'Contact/get') {
      assert.deepEqual(params.where.at(-1), ['Profile.Nexus_ID', '=', 'p']);
      return Response.json({ values: [{ id: 23 }] });
    }
    if (url.href === base + 'Activity/get') return Response.json({ values: created });
    assert.equal(url.href, base + 'Activity/create');
    created.push({ id: 1, ...params.values });
    return Response.json({ values: created });
  });
  const opts = { endpoint, key: 'feed', request, adapter };
  assert.equal((await pull(opts)).preview, 1);
  assert.equal(created.length, 0);
  await assert.rejects(
    pull({
      ...opts,
      apply: true,
      save: async () => {
        throw Error('disk');
      },
    }),
    /disk/,
  );
  let saved = 0;
  assert.equal((await pull({ ...opts, apply: true, save: (n) => (saved = n) })).existing, 1);
  assert.equal(saved, 1);
  assert.equal(created.length, 1);
  assert.deepEqual(created[0].target_contact_id, [23]);
  assert.equal(created[0].details, 'Planning &lt;meeting&gt;');
  assert.doesNotMatch(JSON.stringify(created), /never send/);
});
test('ambiguous matches, missing maps and swapped agencies block a write', async () => {
  const adapter = civiAdapter(config, async () => Response.json({ values: [{ id: 12 }, { id: 13 }] }));
  await assert.rejects(adapter.write(session, true), /exactly one/);
  await assert.rejects(adapter.write({ ...session, person_id: null }, true), /mapping/);
  await assert.rejects(
    pull({ endpoint: endpoint.replace('=a', '=b'), key: 'feed', request, adapter }),
    /tenant/,
  );
});
test('a different CRM adapter receives only allowlisted fields in sequence', async () => {
  const saved = [];
  const opts = {
    endpoint,
    key: 'feed',
    apply: true,
    save: (n) => saved.push(n),
    adapter: {
      async write(row) {
        assert.equal(row.private_notes, undefined);
        return 'created';
      },
    },
    request: async (url) =>
      url.searchParams.get('after') === '0'
        ? Response.json({ ...page, has_more: true })
        : Response.json({ ...page, next: 2, sessions: [{ ...session, session_id: 's2', sequence: 2 }] }),
  };
  assert.equal((await pull(opts)).created, 2);
  assert.deepEqual(saved, [1, 2]);
});

import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileAdapter } from './files.mjs';
test('file delivery is private, repeatable and excludes other fields', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nx-coaching-test-'));
  try {
    const adapter = fileAdapter(dir, endpoint);
    const opts = { request, key: 'feed', endpoint, adapter, save: async () => {} };
    await pull(opts);
    assert.deepEqual(await readdir(dir), []);
    assert.equal((await pull({ ...opts, apply: true })).created, 1);
    assert.equal((await pull({ ...opts, apply: true })).existing, 1);
    const text = await readFile(join(dir, 's.json'), 'utf8');
    assert.doesNotMatch(text, /never send/);
    assert.equal(JSON.parse(text).session.summary, session.summary);
    await assert.rejects(adapter.write({ ...session, summary: 'other' }, true), /Conflicting/);
  } finally {
    await rm(dir, { recursive: true });
  }
});
