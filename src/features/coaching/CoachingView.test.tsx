import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { CoachingView } from './CoachingView';
import { callHttpFunction } from '../../services/httpFunctionClient';
import { csv, followUp, type Case, type Archive } from './model';
vi.mock('../../services/httpFunctionClient', () => ({
  callHttpFunction: vi.fn(),
  getFunctionsBaseUrl: () => '',
}));
vi.mock('../../data/AppDataContext', () => ({
  useViewer: () => ({ personId: 'me', orgId: 'org', ecosystemId: 'eco' }),
  useRepos: () => ({}),
}));
const record = {
  id: '1',
  name: 'Private client',
  coach_id: 'me',
  revision: 1,
  closed: false,
  next_date: '2026-01-02',
} as Case;
it('round trips a private session without including a CRM release by default', async () => {
  const api = vi.mocked(callHttpFunction);
  api.mockImplementation(async (_, args: any) => {
    if (args.action === 'list')
      return { cases: [record], coaches: [{ id: 'me', name: 'Coach' }], connected: true, manager: false };
    if (args.action === 'detail') return { record, goals: [], sessions: [] };
    return { id: '1' };
  });
  render(
    <CoachingView people={[]} organizations={[]} referrals={[]} refresh={() => {}} openReferrals={() => {}} />,
  );
  fireEvent.click(await screen.findByText('Private client'));
  fireEvent.click(await screen.findByText('Record session'));
  expect(screen.queryByText('CRM & export')).toBeNull();
  expect(screen.queryByLabelText('CRM summary')).toBeNull();
  fireEvent.change(screen.getByLabelText('Private notes'), { target: { value: 'Confidential' } });
  fireEvent.click(screen.getByText('Save privately'));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      'coachingWorkspace',
      expect.objectContaining({
        action: 'session',
        case_id: '1',
        organization_id: 'org',
        private_notes: 'Confidential',
        release: false,
        minutes: 60,
      }),
    ),
  );
  expect(await screen.findByText('Session recorded.')).toBeTruthy();
});
it('distinguishes follow-up state and protects spreadsheet exports', () => {
  expect(followUp(record, '2026-01-03')).toBe('Overdue');
  expect(followUp(record, '2026-01-02')).toBe('Today');
  expect(followUp({ ...record, closed: true }, '2026-01-03')).toBe('Closed');
  const body = csv({ cases: [{ ...record, name: '=SUM(1)' }], sessions: [], goals: [] } as unknown as Archive);
  expect(body).toContain("'=SUM(1)");
});
