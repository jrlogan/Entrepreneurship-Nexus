import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NetworkChoiceGate } from './NetworkChoiceGate';
import type { OfferedNetwork } from './networkChoiceApi';

const net = (id: string, status: OfferedNetwork['status']): OfferedNetwork => ({ id, name: `Network ${id}`, region: 'CT', status });
const setup = (networks: OfferedNetwork[]) => {
  const save = vi.fn().mockResolvedValue({});
  const onSaved = vi.fn();
  render(<NetworkChoiceGate networks={networks} save={save} onSaved={onSaved} />);
  return { save, onSaved, go: screen.getByRole('button', { name: 'Save and continue' }) };
};

describe('NetworkChoiceGate', () => {
  it('starts with every network ticked, and joins both once they agree', async () => {
    const { save, onSaved, go } = setup([net('a', 'new'), net('b', 'new')]);
    expect(screen.getByLabelText(/Network a/)).toBeChecked();
    expect(screen.getByLabelText(/Network b/)).toBeChecked();
    const agree = await screen.findByLabelText(/I agree to join/);
    expect(agree).not.toBeChecked();
    expect(go).toBeDisabled();
    await userEvent.click(agree);
    await userEvent.click(go);
    expect(save).toHaveBeenCalledWith({
      network_ids: ['a', 'b'],
      consent: expect.objectContaining({ agreed: true, directory_listing: true, share_details: false }),
    });
    expect(onSaved).toHaveBeenCalled();
  });

  it('lets them opt out of either, but not both', async () => {
    const { save, go } = setup([net('a', 'new'), net('b', 'new')]);
    await userEvent.click(await screen.findByLabelText(/I agree to join/));
    await userEvent.click(screen.getByLabelText(/Network a/));
    await userEvent.click(screen.getByLabelText(/Network b/));
    expect(go).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one');
    await userEvent.click(screen.getByLabelText(/Network b/));
    await userEvent.click(await screen.findByRole('button', { name: 'Save and continue' }));
    expect(save.mock.calls[0][0].network_ids).toEqual(['b']);
  });

  it('asks for no new agreement when only leaving, and keeps a left network unticked', async () => {
    const { save, go } = setup([net('a', 'joined'), net('b', 'joined'), net('c', 'left')]);
    expect(screen.getByLabelText(/Network c/)).not.toBeChecked();
    expect(screen.queryByLabelText(/I agree to join/)).toBeNull();
    await userEvent.click(screen.getByLabelText(/Network a/));
    await vi.waitFor(() => expect(go).toBeEnabled());
    await userEvent.click(go);
    expect(save).toHaveBeenCalledWith({ network_ids: ['b'] });
  });

  it('keeps the answers and says why when saving fails', async () => {
    const { save, onSaved, go } = setup([net('a', 'new'), net('b', 'new')]);
    save.mockRejectedValue(new Error('The terms were just updated.'));
    await userEvent.click(await screen.findByLabelText(/I agree to join/));
    await userEvent.click(go);
    expect(await screen.findByText('The terms were just updated.')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
    expect(go).toBeEnabled();
  });
});
