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
  render(<TrustCenter ecosystem="local" organizations={[]} />);
  expect(await screen.findByText('Help with packaging')).toBeTruthy();
  fireEvent.click(screen.getByText('Allow once'));
  expect(await screen.findByText('Introduction approved.')).toBeTruthy();
  expect(screen.queryByText('Allow once')).toBeNull();
  expect(callHttpFunction).toHaveBeenLastCalledWith('trustCenter', { action: 'approve', id: 'request', ecosystem_id: 'local' });
});

it('offers verification before displaying partner controls', async () => {
  vi.mocked(callHttpFunction).mockResolvedValueOnce({ ...initial, verified: false });
  render(<TrustCenter ecosystem="local" organizations={[]} />);
  expect(await screen.findByText('Send verification email')).toBeTruthy();
  expect(screen.queryByText(/Partner controls/)).toBeNull();
});
