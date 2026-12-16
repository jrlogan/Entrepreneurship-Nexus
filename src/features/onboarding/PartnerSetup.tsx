import React, { useState } from 'react';

const guide = 'https://github.com/jrlogan/Entrepreneurship-Nexus/blob/main/docs/partner-api/README.md';
const paths = ['Use Nexus', 'Connect your CRM', 'Use both'] as const;
export type Destination = 'referrals' | 'coaching' | 'user_management';

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function PartnerSetup({
  scope,
  startInNexus = false,
  partner,
  admin,
  openGuide,
  navigate,
}: {
  scope: string;
  startInNexus?: boolean;
  partner: boolean;
  admin: boolean;
  openGuide: () => void;
  navigate?: (view: Destination) => void;
}) {
  const [path, select] = useState(() => {
    const saved = read(scope);
    return paths.find((p) => p === saved) ?? (startInNexus ? paths[0] : undefined);
  });
  const [temporary, setTemporary] = useState(false);
  const [done, setDone] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(read(scope + ':tasks') || '{}') || {};
    } catch {
      return {};
    }
  });
  function save(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      setTemporary(true);
    }
  }
  const crm = path !== paths[0];
  const hybrid = path === paths[2];
  const [summaryOnly, setSummaryOnly] = useState(() => read(scope + ':summaryOnly') === 'true');
  const skipReferrals = hybrid && !partner && summaryOnly;
  const tasks: [string, string][] = [
    [
      'profile',
      'Check your organization’s services and referral contact. Report corrections to the network admin.',
    ],
  ];
  if (admin)
    tasks.push([
      'team',
      partner ? 'Invite the staff who answer introductions.' : 'Invite staff and assign coaching access.',
    ]);
  if (crm && !skipReferrals) {
    tasks.push(
      ['brief', 'Open the integration guide and download the brief for your developer.'],
      [
        'key',
        admin
          ? 'Use a server-side partner API key for referral calls. Test with fictional records in the sandbox first.'
          : 'Ask your admin to configure the referral connection in the sandbox.',
      ],
    );
    if (!partner)
      tasks.push([
        'mapping',
        'Match stable record IDs and test consent, destination lookup, sending and status updates.',
      ]);
    tasks.push(['incoming', 'Test receiving, accepting and completing a referral in your CRM.']);
  }
  if (path !== paths[1]) {
    if (!partner)
      tasks.push(
        [
          'case',
          'Practice in Coaching with a fictional private case. Save a session without releasing a summary.',
        ],
        ['send', 'With permission, choose a destination in Referrals and check the introduction status.'],
      );
    tasks.push([
      'respond',
      'Review an incoming introduction in Referrals. Accept or decline it, then record the outcome for accepted work.',
    ]);
  }
  if (hybrid && !skipReferrals)
    tasks.push([
      'owner',
      'Choose one place to respond to each referral. Match the same referral ID in both systems.',
    ]);
  if (hybrid && !partner)
    tasks.push([
      'feed',
      'For optional summary copies, have an admin create a separate coaching key in Coaching → CRM & export. Have your developer preview a fictional release before enabling writes.',
    ]);
  if (!partner && path !== paths[1])
    tasks.push([
      'archive',
      admin
        ? 'Download and secure a coaching archive from CRM & export.'
        : 'Confirm who handles archive requests with your admin.',
    ]);
  const descriptions = [
    startInNexus
      ? 'Recommended for the New Haven pilot. No developer or CRM setup required.'
      : 'Start here without a developer. Work directly in Nexus.',
    'Have a developer add referral tools to your existing system.',
    partner
      ? 'Review incoming referrals in Nexus and track them in your CRM.'
      : 'Coach in Nexus and optionally copy approved summaries to your CRM.',
  ];
  return (
    <section className="space-y-4 rounded-xl border bg-white p-5">
      <h2 className="text-xl font-semibold">How will you work?</h2>
      <p className="text-sm">
        Change your checklist anytime in Setup &amp; guides. This choice never changes access or connects
        software.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {paths.map((p, i) => (
          <button
            key={p}
            type="button"
            aria-pressed={path === p}
            onClick={() => {
              select(p);
              save(scope, p);
            }}
            className="rounded-lg border p-4 text-left hover:border-red-800 aria-pressed:border-red-800 aria-pressed:bg-red-50"
          >
            <strong>{p}</strong>
            <span className="mt-1 block text-sm">{descriptions[i]}</span>
          </button>
        ))}
      </div>
      {path && (
        <div>
          <h3 className="font-semibold">
            {path} · {tasks.filter(([id]) => done[id]).length} of {tasks.length} complete
          </h3>
          {startInNexus && path === paths[0] && (
            <p className="my-2 rounded bg-emerald-50 p-3 text-sm text-emerald-950">
              {partner
                ? 'Open Referrals to check your inbox. It will be empty until a founder approves an introduction. Agree on who will respond and record the outcome.'
                : 'Start in Referrals. Confirm the founder wants the introduction and check the partner’s services. Use the app when approval is required.'}
            </p>
          )}
          {hybrid && !partner && (
            <label className="my-2 block rounded bg-indigo-50 p-3 text-sm">
              <input
                type="checkbox"
                checked={summaryOnly}
                onChange={(e) => {
                  setSummaryOnly(e.target.checked);
                  save(scope + ':summaryOnly', String(e.target.checked));
                }}
              />{' '}
              Only copy coaching summaries to my CRM. Skip referral integration tasks. Your agency runs the
              connector. No partner API key is needed for summaries.
            </label>
          )}
          <p className="text-sm text-gray-600">
            {temporary
              ? 'Storage unavailable. Progress lasts until you leave this page.'
              : 'Personal checklist saved only in this browser.'}
          </p>
          {tasks.map(([id, label]) => (
            <label key={id} className="flex items-start gap-2 py-1.5 text-sm">
              <input
                className="mt-1"
                type="checkbox"
                checked={!!done[id]}
                onChange={(e) => {
                  const next = { ...done, [id]: e.target.checked };
                  setDone(next);
                  save(scope + ':tasks', JSON.stringify(next));
                }}
              />
              {label}
            </label>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-4 text-sm font-semibold text-red-900 underline">
        {path && navigate && (
          <>
            {admin && <button onClick={() => navigate('user_management')}>Invite staff</button>}
            {!partner && path !== paths[1] && (
              <button onClick={() => navigate('coaching')}>Open Coaching</button>
            )}
            <button onClick={() => navigate('referrals')}>Open Referrals</button>
          </>
        )}
        {crm && <button onClick={openGuide}>Open the integration guide</button>}
      </div>
      <p className="text-sm">
        {!partner &&
          'Assigned coaches and authorized agency admins can read case history, including earlier sessions after reassignment. Admins can export private cases as JSON or CSV. The one-way coaching feed includes only separately released summaries with dates, duration and identifiers. '}
        Referral notes are shared with the recipient and may be reviewed by the founder. Never include private
        notes or use referrals for marketing.
      </p>
      <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm underline" aria-label="Partner guides">
        {[
          'Getting started',
          'Admin guide',
          ...(partner ? [] : ['Coaching']),
          'Referrals',
          'Privacy and trust',
          ...(crm ? ['Connecting your CRM', 'Developer reference'] : []),
          'Exporting and leaving',
        ].map((title) => (
          <a
            key={title}
            target="_blank"
            rel="noreferrer"
            href={guide + '#' + title.toLowerCase().replaceAll(' ', '-')}
          >
            {title}
          </a>
        ))}
      </nav>
    </section>
  );
}
