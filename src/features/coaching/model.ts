export type Case = {
  id: string;
  name: string;
  person_id: string | null;
  coach_id: string;
  revision: number;
  next_date: string;
  closed: boolean;
  updated_at: string;
};
export type Goal = { id: string; title: string; due: string; completed_at: string | null };
export type Session = {
  id: string;
  date: string;
  minutes: number;
  next_date: string;
  crm_summary: string;
  created_at: string;
} & Record<string, string | number>;
export type Caseload = {
  cases: Case[];
  manager: boolean;
  coaches: { id: string; name: string }[];
  connected: boolean;
};
export type Detail = { record: Case; sessions: Session[]; goals: Goal[] };
export type Archive = {
  schema: string;
  organization_id: string;
  ecosystem_id: string;
  exported_at: string;
  cases: Case[];
  sessions: Session[];
  goals: Goal[];
};
export const prompts = [
  ['progress', 'Progress since last session'],
  ['challenges', 'Challenges'],
  ['advice', 'Guidance given'],
  ['founder_actions', 'Entrepreneur commitments'],
  ['coach_actions', 'Coach commitments'],
  ['private_notes', 'Private notes'],
];
export function localDay(d = new Date()) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function followUp(c: Case, today: string) {
  if (c.closed) return 'Closed';
  if (!c.next_date) return 'Unscheduled';
  if (c.next_date === today) return 'Today';
  return c.next_date < today ? 'Overdue' : 'Upcoming';
}
function cell(value: unknown) {
  const text = String(value ?? '');
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
// One row per record. Session and goal case_id values join back to case rows.
export function csv(a: Archive) {
  const { cases, sessions, goals, ...meta } = a;
  const rows: Record<string, unknown>[] = [
    ...cases.map((c) => ({ ...meta, type: 'case', ...c })),
    ...goals.map((g) => ({ ...meta, type: 'goal', ...g })),
    ...sessions.map((s) => ({ ...meta, type: 'session', ...s })),
  ];
  const keys = [...new Set([...Object.keys(meta), 'type', 'id', ...rows.flatMap((r) => Object.keys(r))])];
  return [keys.map(cell).join(','), ...rows.map((row) => keys.map((k) => cell(row[k])).join(','))].join('\r\n');
}
export function download(archive: Archive, format: 'csv' | 'json') {
  const blob =
    format === 'csv'
      ? new Blob([csv(archive)], { type: 'text/csv;charset=utf-8' })
      : new Blob([JSON.stringify(archive, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download =
    ['coaching', archive.organization_id, archive.ecosystem_id, localDay()].join('-') + '.' + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
