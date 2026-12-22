import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TrustCenter } from './TrustCenter';
import { callHttpFunction } from '../../services/httpFunctionClient';

vi.mock('../../app/config', () => ({ CONFIG: { IS_DEMO_MODE: false } }));
vi.mock('../../services/firebaseApp', () => ({ isFirebaseEnabled: () => true }));
vi.mock('../../services/httpFunctionClient', () => ({ callHttpFunction: vi.fn() }));
vi.mock('../../shared/ui/Components', () => ({ Card: ({ children }: React.PropsWithChildren) => <div>{children}</div> }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

const initial = { verified: true, requests: [], blocked: [], history: [] };
it('shows the note before allowing a one-time introduction and refreshes the result', async () => {
  vi.mocked(callHttpFunction).mockResolvedValueOnce({ ...initial, requests: [
    { id: 'request', recipient: 'Agency', notes: 'Help with packaging', expires: Date.now() + 10000, status: 'awaiting_founder' },
  ] }).mockResolvedValueOnce(initial);
  render(<TrustCenter networks={[{ id: 'local', name: 'Local' }]} organizations={[]} />);
  expect(await screen.findByText('Help with packaging')).toBeTruthy();
  fireEvent.click(screen.getByText('Allow once'));
  expect(await screen.findByText('Introduction approved.')).toBeTruthy();
  expect(screen.queryByText('Allow once')).toBeNull();
  expect(callHttpFunction).toHaveBeenLastCalledWith('trustCenter', { action: 'approve', id: 'request', ecosystem_id: 'local' });
});

it('offers verification before displaying partner controls', async () => {
  vi.mocked(callHttpFunction).mockResolvedValueOnce({ ...initial, verified: false });
  render(<TrustCenter networks={[{ id: 'local', name: 'Local' }]} organizations={[]} />);
  expect(await screen.findByText('Send verification email')).toBeTruthy();
  expect(screen.queryByText(/Partner controls/)).toBeNull();
});

it('collects waiting introductions from every network and answers in the right one', async () => {
  const request = (id: string, recipient: string) => ({ ...initial, requests: [
    { id, recipient, notes: '', expires: Date.now() + 10000, status: 'awaiting_founder' }] });
  vi.mocked(callHttpFunction).mockImplementation(async (_name, body) => {
    const { ecosystem_id, action } = body as { ecosystem_id: string; action?: string };
    if (action) return initial;
    return ecosystem_id === 'city' ? request('r1', 'City Agency') : request('r2', 'State Agency');
  });
  render(<TrustCenter networks={[{ id: 'city', name: 'City' }, { id: 'state', name: 'Statewide' }]} organizations={[]} />);
  expect(await screen.findByText(/City Agency/)).toBeTruthy();
  expect(screen.getByText('· Statewide')).toBeTruthy();
  fireEvent.click(screen.getAllByText('Allow once')[1]);
  expect(await screen.findByText('Introduction approved.')).toBeTruthy();
  expect(callHttpFunction).toHaveBeenLastCalledWith('trustCenter', { action: 'approve', id: 'r2', ecosystem_id: 'state' });
  expect(screen.getByText(/City Agency/)).toBeTruthy();
  expect(screen.queryByText(/State Agency/)).toBeNull();
});

it('still shows one network when another cannot be loaded', async () => {
  vi.mocked(callHttpFunction).mockImplementation(async (_name, body) => {
    if ((body as { ecosystem_id: string }).ecosystem_id === 'state') throw new Error('down');
    return initial;
  });
  render(<TrustCenter networks={[{ id: 'city', name: 'City' }, { id: 'state', name: 'Statewide' }]} organizations={[]} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Statewide');
  expect(screen.getByText(/0 waiting/)).toBeTruthy();
});
