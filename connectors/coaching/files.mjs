import { randomUUID } from 'node:crypto';
import { link, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';

// Publish a complete file atomically. Never replace a conflicting import.
export function fileAdapter(directory, endpoint) {
  if (!directory || !isAbsolute(directory)) throw new Error('Set NEXUS_EXPORT_DIR to a private absolute path.');
  const url = new URL(endpoint);
  const organization_id = url.searchParams.get('organization_id');
  const ecosystem_id = url.searchParams.get('ecosystem_id');
  if (!organization_id || !ecosystem_id) throw new Error('Use an organization-specific feed URL.');
  return {
    destination: 'files:' + directory,
    async write(session, apply) {
      if (!apply) return 'preview';
      await mkdir(directory, { mode: 0o700, recursive: true });
      const file = join(directory, session.session_id + '.json');
      const temp = join(directory, '.' + randomUUID() + '.tmp');
      const text =
        JSON.stringify(
          { schema: 'nexus.coaching.session.v1', organization_id, ecosystem_id, session },
          null,
          2,
        ) + '\n';
      await writeFile(temp, text, { flag: 'wx', mode: 0o600 });
      try {
        await link(temp, file);
        return 'created';
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        if ((await readFile(file, 'utf8')) !== text)
          throw new Error('Conflicting JSON file for sequence ' + session.sequence + '.');
        return 'existing';
      } finally {
        await unlink(temp);
      }
    },
  };
}
