import React, { useEffect, useState } from 'react';
import { useRepos, useViewer } from '../../data/AppDataContext';
import type { Organization, Person, Referral } from '../../domain/types';
import { callHttpFunction, getFunctionsBaseUrl } from '../../services/httpFunctionClient';
import { CreateReferralModal } from '../referrals/CreateReferralModal';
import { localDay, followUp, prompts, download, type Caseload, type Archive, type Detail } from './model';

const input =
  'block mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 w-full min-w-0 text-sm font-normal text-slate-900';
const button =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const primary =
  'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50';
const card = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const fields = (f: HTMLFormElement) => Object.fromEntries(new FormData(f));
const asDate = (date: string) =>
  date
    ? new Date(date + 'T12:00:00').toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Unscheduled';
type Props = {
  people: Person[];
  organizations: Organization[];
  referrals: Referral[];
  refresh: () => void;
  openReferrals: () => void;
};

export function CoachingView({ people, organizations, referrals, refresh, openReferrals }: Props) {
  const viewer = useViewer();
  const repos = useRepos();
  const org = organizations.find((o) => o.id === viewer.orgId);
  const scope = { organization_id: viewer.orgId, ecosystem_id: viewer.ecosystemId };
  const api = <T,>(action: string, args: object = {}) =>
    callHttpFunction<object, T>('coachingWorkspace', { ...scope, action, ...args });
  const [list, setList] = useState<Caseload>();
  const [detail, setDetail] = useState<Detail>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState('Active');
  const [search, setSearch] = useState('');
  const [panel, setPanel] = useState<'new' | 'session' | 'settings' | 'case'>('case');
  const [key, setKey] = useState('');
  const [release, setRelease] = useState(false);
  const [refer, setRefer] = useState(false);
  const [link, setLink] = useState('');
  const today = localDay();
  const c = detail?.record;
  const subject = people.find((p) => p.id === c?.person_id);
  const venture = organizations.find((o) => o.id === subject?.organization_id);
  const related = referrals.filter(
    (r) =>
      c?.person_id &&
      r.subject_person_id === c.person_id &&
      [r.receiving_org_id, r.referring_org_id].includes(viewer.orgId),
  );
  const coachName = (id: string) => list?.coaches.find((u) => u.id === id)?.name || 'Former coach';
  const cases = list?.cases || [];
  const visible = cases
    .filter(
      (row) =>
        (filter === 'Active' ? !row.closed : followUp(row, today) === filter) &&
        (row.name + ' ' + coachName(row.coach_id)).toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => (a.next_date || 'z').localeCompare(b.next_date || 'z') || a.name.localeCompare(b.name));
  const open = async (id: string) => {
    const result = await api<Detail>('detail', { case_id: id });
    setDetail(result);
    setPanel('case');
    setRelease(false);
    setKey('');
  };
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await task();
    } catch (e) {
      if ((e as { status?: number })?.status === 403) {
        setList(undefined);
        setDetail(undefined);
        setKey('');
        setPanel('case');
      }
      setError(e instanceof Error ? e.message : 'Unable to process request.');
    } finally {
      setBusy(false);
    }
  };
  async function load(id?: string) {
    const result = await api<Caseload>('list');
    setList(result);
    if (id && result.cases.some((row) => row.id === id)) await open(id);
    else setDetail(undefined);
  }
  useEffect(() => {
    void run(() => load());
  }, []);
  const save = (action: string, data: object) =>
    run(async () => {
      const { id } = await api<{ id: string }>(action, { case_id: c?.id, revision: c?.revision, ...data });
      setFilter(action === 'close' && c && !c.closed ? 'Closed' : 'Active');
      setSearch('');
      setLink('');
      await load(id);
      setNotice(action === 'session' ? 'Session recorded.' : 'Saved.');
    });
  const exportData = (format: 'csv' | 'json') =>
    run(async () => {
      if (
        window.confirm(
          'Download all cases including confidential notes? Store this file only in a restricted location.',
        )
      )
        download(await api<Archive>('export'), format);
    });
  const connect = (action: 'connect' | 'disconnect') =>
    run(async () => {
      if (
        !window.confirm(
          action === 'connect'
            ? 'Replace any existing key? The new reader can access all previously released summaries for this organization in this network.'
            : 'Revoke CRM access? Data already copied to a CRM stays there.',
        )
      )
        return;
      const result = await api<{ token: string }>(action);
      setKey(result.token || '');
      setList((s) => s && { ...s, connected: !!result.token });
    });
  const changePanel = (next: typeof panel) => {
    setPanel(next);
    setKey('');
    setRelease(false);
    setLink('');
    setNotice('');
    setError('');
  };
  const exports = (
    <div className="flex flex-wrap gap-2">
      <button className={button} onClick={() => exportData('json')}>
        Download JSON
      </button>
      <button className={button} onClick={() => exportData('csv')}>
        Download CSV
      </button>
    </div>
  );
  return (
    <div className="space-y-5 text-sm text-slate-700">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">{org?.name}</p>
          <h1 className="text-2xl font-bold text-slate-900">Coaching</h1>
        </div>
        {list && (
          <div className="flex flex-wrap gap-2">
            {list.manager && (
              <button
                className={button}
                disabled={busy || panel === 'session'}
                onClick={() => changePanel('settings')}
              >
                CRM &amp; export
              </button>
            )}
            <button
              className={primary}
              disabled={busy || panel === 'session'}
              onClick={() => changePanel('new')}
            >
              + New case
            </button>
          </div>
        )}
      </header>
      {error && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
          {error}{' '}
          <button className="underline" onClick={() => void run(() => load(c?.id))}>
            Refresh
          </button>
        </div>
      )}
      {busy && <p role="status">Working…</p>}
      {notice && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-800">
          {notice}
        </p>
      )}
      {!list && error && ['eso_admin', 'platform_admin'].includes(viewer.role) && (
        <div className={card}>
          <p className="mb-2">Organization administrators can request their archive after membership ends.</p>
          {exports}
          <button className={button} onClick={() => connect('disconnect')}>
            Revoke CRM key
          </button>
        </div>
      )}
      {list && (
        <fieldset disabled={busy} className="space-y-5 min-w-0">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {['Active', 'Today', 'Overdue', 'Closed'].map((s) => (
              <button
                key={s}
                disabled={panel === 'session'}
                aria-pressed={filter === s}
                onClick={() => {
                  setFilter(s);
                  setSearch('');
                  setDetail(undefined);
                  changePanel('case');
                }}
                className={
                  'flex items-center justify-between rounded-xl border p-4 text-left font-medium ' +
                  (filter === s
                    ? 'bg-indigo-50 border-indigo-400 text-indigo-900'
                    : 'bg-white border-slate-200')
                }
              >
                {s}
                <span className={'text-xl font-semibold ' + (s === 'Overdue' ? 'text-amber-700' : '')}>
                  {cases.filter((r) => (s === 'Active' ? !r.closed : followUp(r, today) === s)).length}
                </span>
              </button>
            ))}
          </div>
          {panel === 'settings' && list.manager ? (
            <section className={card + ' space-y-4'}>
              <div className="flex justify-between">
                <h2 className="text-lg font-bold">Your organization’s records</h2>
                <button className={button} onClick={() => changePanel('case')}>
                  Back to cases
                </button>
              </div>
              <p>
                The archive includes your organization’s cases, goals, sessions and private notes in this
                network. JSON preserves original values. CSV is for spreadsheets.
              </p>
              {exports}
              <h3 className="border-t pt-4 font-semibold">
                CRM connection · {list.connected ? 'Key enabled' : 'Off'}
              </h3>
              <p>
                A separate read-only key lets a connector pull approved summaries, dates, duration and record
                IDs. It cannot read the archive. Configure the adapter on your own server.
              </p>
              <a
                href="https://github.com/jrlogan/Entrepreneurship-Nexus/tree/main/connectors/coaching"
                className="inline-block font-medium text-indigo-700 underline"
                target="_blank"
                rel="noreferrer"
              >
                CiviCRM setup and other CRM adapters ↗
              </a>
              <code className="block break-all rounded bg-slate-100 p-3">
                {getFunctionsBaseUrl() + '/coachingWorkspace?' + new URLSearchParams(scope)}
              </code>
              <div className="flex gap-2">
                <button className={button} onClick={() => connect('connect')}>
                  {list.connected ? 'Rotate key' : 'Create read-only key'}
                </button>
                {list.connected && (
                  <button className={button} onClick={() => connect('disconnect')}>
                    Revoke key
                  </button>
                )}
              </div>
              {key && (
                <div className="rounded bg-amber-50 p-3">
                  Shown once. Store in your server’s secret manager.
                  <code className="block break-all py-2">{key}</code>
                  <button className={button} onClick={() => setKey('')}>
                    Hide key
                  </button>
                </div>
              )}
            </section>
          ) : (
            <div className="grid items-start gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
              <aside className={card + ' space-y-3'}>
                <h2 className="font-bold text-slate-900">{list.manager ? 'Team cases' : 'My cases'}</h2>
                <input
                  className={input}
                  type="search"
                  placeholder="Search cases"
                  aria-label="Search cases"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <div className="max-h-96 overflow-auto">
                  {visible.map((r) => (
                    <button
                      key={r.id}
                      disabled={panel === 'session'}
                      onClick={() => void run(() => open(r.id))}
                      className={
                        'block w-full rounded-lg px-3 py-3 text-left ' +
                        (c?.id === r.id ? 'bg-indigo-50' : 'hover:bg-slate-50')
                      }
                    >
                      <span className="block break-words font-semibold text-slate-900">{r.name}</span>
                      <span className="block text-xs text-slate-500">{coachName(r.coach_id)}</span>
                      <span className={'text-xs ' + (followUp(r, today) === 'Overdue' ? 'text-amber-700' : '')}>
                        {followUp(r, today)} {r.next_date && !r.closed && ' · ' + asDate(r.next_date)}
                      </span>
                    </button>
                  ))}
                </div>
                {!visible.length && <p>No matching cases.</p>}
              </aside>
              {panel === 'new' ? (
                <form
                  className={card + ' space-y-4'}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save('create', fields(e.currentTarget));
                  }}
                >
                  <h2 className="text-lg font-bold">New coaching case</h2>
                  <label className="block">
                    Entrepreneur
                    <select
                      className={input}
                      name="person_id"
                      value={link}
                      onChange={(e) => setLink(e.target.value)}
                    >
                      <option value="">Local case · no network profile</option>
                      {people
                        .filter(
                          (p) =>
                            p.id !== viewer.personId && (!p.system_role || p.system_role === 'entrepreneur'),
                        )
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.first_name} {p.last_name}{' '}
                            {organizations.find((o) => o.id === p.organization_id)?.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {!link && (
                    <label className="block">
                      Case name or local reference
                      <input className={input} name="name" required maxLength={150} />
                    </label>
                  )}
                  <label className="block">
                    Coach
                    <select name="coach_id" className={input} defaultValue={viewer.personId}>
                      {list.coaches.map((u) => (
                        <option value={u.id} key={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    Next appointment or follow-up
                    <input type="date" name="next_date" className={input} />
                  </label>
                  <p>
                    Only the assigned coach and your organization’s administrators can open the case. Creating a
                    case sends no email.
                  </p>
                  <button className={primary}>Create case</button>{' '}
                  <button type="button" className={button} onClick={() => changePanel('case')}>
                    Cancel
                  </button>
                </form>
              ) : !c ? (
                <section className={card + ' py-12 text-center'}>
                  <h2 className="mb-2 text-lg font-bold text-slate-900">
                    {cases.length ? 'Choose a case' : 'Start your first coaching case'}
                  </h2>
                  <p className="mx-auto max-w-md">
                    Track goals, follow-ups and sessions privately. A referral is a separate action and never
                    includes coaching notes automatically.
                  </p>
                </section>
              ) : panel === 'session' ? (
                <form
                  className={card + ' space-y-4'}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = fields(e.currentTarget);
                    void save('session', {
                      ...d,
                      minutes: Number(d.minutes),
                      permission: d.permission === 'on',
                      release,
                    });
                  }}
                >
                  <h2 className="text-lg font-bold">Record a session · {c.name}</h2>
                  <p>
                    Visible to the assigned coach and organization administrators. Leave out anything they
                    should not see.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label>
                      Date
                      <input
                        type="date"
                        name="date"
                        defaultValue={today}
                        max={today}
                        required
                        className={input}
                      />
                    </label>
                    <label>
                      Minutes
                      <input
                        type="number"
                        name="minutes"
                        defaultValue={60}
                        required
                        min={1}
                        max={1440}
                        className={input}
                      />
                    </label>
                    {prompts.map(([id, label]) => (
                      <label key={id}>
                        {label}
                        <textarea
                          className={input}
                          name={id}
                          maxLength={id === 'private_notes' ? 8000 : 2000}
                          rows={3}
                        />
                      </label>
                    ))}
                  </div>
                  <label className="block">
                    Next appointment or follow-up
                    <input
                      className={input}
                      name="next_date"
                      type="date"
                      defaultValue={c.next_date > today ? c.next_date : ''}
                    />
                  </label>
                  {list.connected && (
                    <div className="rounded-lg bg-indigo-50 p-4">
                      <label>
                        <input
                          type="checkbox"
                          checked={release}
                          onChange={(e) => setRelease(e.target.checked)}
                        />{' '}
                        Release a separate summary to our CRM
                      </label>
                      {release && (
                        <>
                          <p className="mt-2">
                            Only this summary, dates, duration and IDs will be available to the connector. Other
                            CRM users may see it.
                          </p>
                          <textarea
                            aria-label="CRM summary"
                            name="summary"
                            required
                            maxLength={1500}
                            className={input}
                          />
                          <label>
                            <input type="checkbox" name="permission" required /> I have permission to share
                            these details with our CRM.
                          </label>
                        </>
                      )}
                    </div>
                  )}
                  <button className={primary}>{release ? 'Save and release summary' : 'Save privately'}</button>{' '}
                  <button className={button} type="button" onClick={() => changePanel('case')}>
                    Cancel
                  </button>
                </form>
              ) : (
                <div key={c.id + '-' + c.revision} className="min-w-0 space-y-4">
                  <section className={card + ' space-y-4'}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="break-words text-xl font-bold text-slate-900">{c.name}</h2>
                        <p>
                          {coachName(c.coach_id)} · {c.closed ? 'Closed' : asDate(c.next_date)}
                        </p>
                      </div>
                      {!c.closed && (
                        <button className={primary} onClick={() => changePanel('session')}>
                          Record session
                        </button>
                      )}
                    </div>
                    <details>
                      <summary className="cursor-pointer font-medium text-indigo-700">
                        Schedule &amp; assignment
                      </summary>
                      {!c.closed && (
                        <form
                          className="mt-3 flex flex-wrap items-end gap-2"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void save('schedule', fields(e.currentTarget));
                          }}
                        >
                          <label>
                            Next appointment or follow-up
                            <input type="date" name="next_date" className={input} defaultValue={c.next_date} />
                          </label>
                          <button className={button}>Save date</button>
                        </form>
                      )}
                      {list.manager && (
                        <form
                          className="my-3 flex flex-wrap items-end gap-2"
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (
                              window.confirm(
                                'Give the selected coach access to all past sessions and private notes?',
                              )
                            )
                              void save('assign', fields(e.currentTarget));
                          }}
                        >
                          <label>
                            Assigned coach
                            <select required name="coach_id" className={input} defaultValue={c.coach_id}>
                              <option value="">Choose coach</option>
                              {list.coaches.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <button className={button}>Reassign</button>
                        </form>
                      )}
                      <button
                        className={button + ' mt-3'}
                        onClick={() => void save('close', { closed: !c.closed })}
                      >
                        {c.closed ? 'Reopen case' : 'Close case'}
                      </button>
                    </details>
                  </section>
                  <section className={card + ' space-y-3'}>
                    <h3 className="font-bold text-slate-900">
                      Goals · {detail.goals.filter((g) => g.completed_at).length} of {detail.goals.length}{' '}
                      complete
                    </h3>
                    {detail.goals.map((g) => (
                      <label key={g.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          disabled={c.closed}
                          checked={!!g.completed_at}
                          onChange={(e) => void save('progress', { goal_id: g.id, done: e.target.checked })}
                        />
                        <span
                          className={
                            'grow break-words ' + (g.completed_at ? 'line-through text-slate-500' : '')
                          }
                        >
                          {g.title}
                        </span>
                        {g.due && (
                          <span
                            className={'text-xs ' + (!g.completed_at && g.due < today ? 'text-amber-700' : '')}
                          >
                            {asDate(g.due)}
                          </span>
                        )}
                      </label>
                    ))}
                    {!c.closed && (
                      <form
                        className="flex flex-wrap items-end gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void save('goal', fields(e.currentTarget));
                        }}
                      >
                        <label className="grow">
                          New goal
                          <input className={input} required name="title" maxLength={300} />
                        </label>
                        <label>
                          Due date
                          <input type="date" name="due" className={input} />
                        </label>
                        <button className={button}>Add goal</button>
                      </form>
                    )}
                  </section>
                  <section className={card + ' space-y-3'}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-bold text-slate-900">Referrals</h3>
                      {!c.closed && subject && venture && (
                        <button className={button} onClick={() => setRefer(true)}>
                          Start referral
                        </button>
                      )}
                      <button className="text-indigo-700 underline" onClick={openReferrals}>
                        All referrals
                      </button>
                    </div>
                    {!subject && (
                      <p>
                        This case has no available network profile. Use the formal referral form only with
                        permission.
                      </p>
                    )}
                    {subject && !venture && (
                      <p>Use the formal referral form for an entrepreneur without a linked venture.</p>
                    )}
                    {related.map((r) => (
                      <div key={r.id} className="flex justify-between gap-2">
                        <span>
                          {asDate(r.date.slice(0, 10))} ·{' '}
                          {
                            organizations.find(
                              (o) =>
                                o.id ===
                                (r.receiving_org_id === viewer.orgId ? r.referring_org_id : r.receiving_org_id),
                            )?.name
                          }
                        </span>
                        <span>
                          {r.status} {r.outcome}
                        </span>
                      </div>
                    ))}
                    {refer && subject && venture && (
                      <CreateReferralModal
                        isOpen
                        onClose={() => setRefer(false)}
                        subjectOrg={venture}
                        subjectPersonId={subject.id}
                        organizations={organizations}
                        currentOrgId={viewer.orgId}
                        onSave={async (r) => {
                          if (r.subject_person_id !== subject.id)
                            throw new Error('Select the person on this case.');
                          await repos.referrals.add({ ...r, id: 'ref_' + Date.now() } as Referral);
                          setRefer(false);
                          refresh();
                          setNotice(
                            'Introduction submitted. If approval is required, it appears here after the founder approves.',
                          );
                        }}
                      />
                    )}
                  </section>
                  <section className={card + ' space-y-3'}>
                    <h3 className="font-bold text-slate-900">Session history · {detail.sessions.length}</h3>
                    {!detail.sessions.length && <p>No sessions recorded yet.</p>}
                    {[...detail.sessions]
                      .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
                      .map((s) => (
                        <details className="border-t pt-3" key={s.id}>
                          <summary className="cursor-pointer font-medium">
                            {asDate(s.date)} · {s.minutes} min ·{' '}
                            {s.crm_summary ? 'Summary released' : 'Private'}
                          </summary>
                          {[...prompts, ['crm_summary', 'Released CRM summary']].map(([id, label]) =>
                            s[id] ? (
                              <div key={id} className="mt-3">
                                <strong>{label}</strong>
                                <p className="whitespace-pre-wrap break-words">{s[id]}</p>
                              </div>
                            ) : null,
                          )}
                          {s.next_date && <p className="mt-2">Follow-up planned for {asDate(s.next_date)}</p>}
                        </details>
                      ))}
                  </section>
                </div>
              )}
            </div>
          )}
        </fieldset>
      )}
    </div>
  );
}
