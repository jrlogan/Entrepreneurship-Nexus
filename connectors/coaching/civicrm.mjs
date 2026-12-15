// Each installation supplies the API4 field name for the Nexus person ID.
// No email matching, contact creation or fallback to the system contact.
function ensure(condition, message) {
  if (!condition) throw new Error(message);
}
function html(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\n', '<br>');
}
export function civiAdapter(config, request = fetch) {
  const { base, token, source, type, personField, caseMap = {} } = config;
  const url = new URL(base);
  ensure(
    url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname.endsWith('/civicrm/ajax/api4/'),
    'Expected an HTTPS CiviCRM API4 base URL ending in /civicrm/ajax/api4/',
  );
  ensure(
    token && Number.isSafeInteger(source) && source > 0 && Number.isSafeInteger(type) && type > 0,
    'Set the CiviCRM key, source contact and activity type.',
  );
  if (personField) ensure(/^\w+\.\w+$/.test(personField), 'Use the API4 custom group and field names.');
  async function call(path, params) {
    const response = await request(new URL(path, url), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: { 'X-Civi-Auth': 'Bearer ' + token, 'X-Requested-With': 'XMLHttpRequest' },
      body: new URLSearchParams({ params: JSON.stringify(params) }),
    });
    ensure(response.ok, 'CiviCRM request failed at ' + path + ' (' + response.status + ').');
    const data = await response.json();
    ensure(
      !data.error_code && !data.error_message && !data.is_error && Array.isArray(data.values),
      'Invalid CiviCRM result at ' + path + '.',
    );
    return data.values;
  }
  return {
    destination: url.href + '#' + type,
    async write(session, apply) {
      const mapped = caseMap[session.case_id];
      const where = [
        ['is_deleted', '=', false],
        ['contact_type', '=', 'Individual'],
      ];
      if (mapped !== undefined) {
        ensure(Number.isSafeInteger(mapped) && mapped > 0, 'Invalid case mapping.');
        where.push(['id', '=', mapped]);
      } else {
        ensure(session.person_id && personField, 'Missing CRM mapping for sequence ' + session.sequence + '.');
        where.push([personField, '=', session.person_id]);
      }
      const contacts = await call('Contact/get', { select: ['id'], where, limit: 2 });
      ensure(
        contacts.length === 1 && Number(contacts[0].id) > 0,
        'Expected exactly one CRM contact for sequence ' + session.sequence + '.',
      );
      const contact = Number(contacts[0].id);
      const subject = 'Nexus coaching [' + session.session_id + ']';
      const existing = await call('Activity/get', {
        select: ['id', 'target_contact_id', 'activity_type_id'],
        where: [['subject', '=', subject]],
        limit: 2,
      });
      if (existing.length) {
        ensure(
          existing.length === 1 &&
            Number(existing[0].activity_type_id) === type &&
            Array.isArray(existing[0].target_contact_id) &&
            existing[0].target_contact_id.length === 1 &&
            Number(existing[0].target_contact_id[0]) === contact,
          'Conflicting activity for sequence ' + session.sequence + '.',
        );
        return 'existing';
      }
      if (!apply) return 'preview';
      const created = await call('Activity/create', {
        values: {
          subject,
          activity_type_id: type,
          'status_id:name': 'Completed',
          activity_date_time: session.date + ' 12:00:00',
          duration: session.minutes,
          source_contact_id: source,
          target_contact_id: [contact],
          details: html(session.summary),
        },
      });
      ensure(created.length === 1 && created[0].id, 'Unconfirmed CRM write. Recheck before retrying.');
      return 'created';
    },
  };
}
