import { fileAdapter } from './files.mjs';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { civiAdapter } from './civicrm.mjs';

export async function pull({ endpoint, key, adapter, apply = false, after = 0, save, request = fetch }) {
  const url = new URL(endpoint);
  if (
    !key ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    !Number.isSafeInteger(after) ||
    after < 0
  )
    throw new Error('Check the Nexus feed URL, key and cursor.');
  const counts = { preview: 0, created: 0, existing: 0 };
  for (;;) {
    url.searchParams.set('after', String(after));
    const response = await request(url, {
      headers: { Authorization: 'Bearer ' + key },
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error('Feed request failed (' + response.status + ').');
    const page = await response.json();
    if (
      page.schema !== 'nexus.coaching.v1' ||
      !Array.isArray(page.sessions) ||
      page.organization_id !== url.searchParams.get('organization_id') ||
      page.ecosystem_id !== url.searchParams.get('ecosystem_id') ||
      typeof page.has_more !== 'boolean' ||
      (page.has_more && !page.sessions.length) ||
      page.next !== after + page.sessions.length
    )
      throw new Error('Unexpected feed version, tenant or cursor.');
    for (const row of page.sessions) {
      const { sequence, session_id, case_id, person_id, date, minutes, summary, released_at } = row;
      if (
        sequence !== after + 1 ||
        !/^[\w-]{1,160}$/.test(session_id || '') ||
        !case_id ||
        typeof summary !== 'string' ||
        !summary ||
        !Number.isSafeInteger(minutes) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)
      )
        throw new Error('Invalid session at sequence ' + (after + 1) + '.');
      const status = await adapter.write(
        { sequence, session_id, case_id, person_id, date, minutes, summary, released_at },
        apply,
      );
      if (!['existing', 'created', ...(!apply ? ['preview'] : [])].includes(status))
        throw new Error('Destination did not acknowledge this session.');
      counts[status]++;
      if (apply) await save(sequence);
      after = sequence;
    }
    if (!page.has_more) return counts;
  }
}

async function main() {
  const env = process.env;
  const apply = process.argv.includes('--apply');
  if (!env.NEXUS_STATE_DIR) throw new Error('Set a private NEXUS_STATE_DIR.');
  if (process.argv.slice(2).some((arg) => !['--files', '--apply'].includes(arg)))
    throw new Error('Unknown connector option.');
  const adapter = process.argv.includes('--files')
    ? fileAdapter(env.NEXUS_EXPORT_DIR, env.NEXUS_FEED_URL)
    : civiAdapter({
        base: env.CIVI_API_URL,
        token: env.CIVI_KEY,
        source: Number(env.CIVI_SOURCE_ID),
        type: Number(env.CIVI_ACTIVITY_TYPE_ID),
        personField: env.CIVI_PERSON_FIELD,
        caseMap: env.CIVI_CASE_MAP ? JSON.parse(await readFile(env.CIVI_CASE_MAP, 'utf8')) : {},
      });
  const endpoint = env.NEXUS_FEED_URL;
  const id = createHash('sha256')
    .update(JSON.stringify([endpoint, adapter.destination]))
    .digest('hex');
  await mkdir(env.NEXUS_STATE_DIR, { recursive: true, mode: 0o700 });
  const file = join(env.NEXUS_STATE_DIR, id);
  await mkdir(file + '.lock', { mode: 0o700 });
  try {
    const after = Number(
      await readFile(file, 'utf8').catch((e) => {
        if (e.code === 'ENOENT') return '0';
        throw e;
      }),
    );
    const save = async (seq) => {
      await writeFile(file + '.tmp', String(seq), { mode: 0o600 });
      await rename(file + '.tmp', file);
    };
    console.log(
      apply ? 'Applied' : 'Preview',
      await pull({ endpoint, key: env.NEXUS_FEED_KEY, adapter, apply, after, save }),
    );
  } finally {
    await rm(file + '.lock', { recursive: true });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((e) => {
    console.error(
      e.code || (e.constructor === Error ? e.message : 'Check configuration, response format or connectivity.'),
    );
    process.exitCode = 1;
  });
