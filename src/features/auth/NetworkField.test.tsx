import React from 'react';
import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { NetworkField } from './NetworkField';

vi.mock('./signupNetworksApi', () => ({}));

const statewide = { id: 'eco_state', name: 'Statewide Community', region: 'Connecticut' };
const city = { id: 'eco_city', name: 'City Network', region: '' };
const base = { value: 'eco_state', failed: false, onChange: vi.fn(), onRetry: vi.fn() };

it('states the network when there is only one', () => {
  render(<NetworkField {...base} networks={[statewide]} />);
  expect(screen.getByText('Statewide Community (Connecticut)')).toBeTruthy();
  expect(screen.queryByRole('combobox')).toBeNull();
});

it('offers a labelled menu when there is a choice', () => {
  const onChange = vi.fn();
  render(<NetworkField {...base} networks={[city, statewide]} onChange={onChange} />);
  const menu = screen.getByLabelText('Network you are joining') as HTMLSelectElement;
  expect([...menu.options].map((o) => o.text)).toEqual(['City Network', 'Statewide Community (Connecticut)']);
  fireEvent.change(menu, { target: { value: 'eco_city' } });
  expect(onChange).toHaveBeenCalledWith('eco_city');
});

it('never substitutes a network when the list cannot be loaded', () => {
  const onRetry = vi.fn();
  render(<NetworkField {...base} networks={null} failed onRetry={onRetry} />);
  expect(screen.getByRole('alert').textContent).toContain('could not load');
  fireEvent.click(screen.getByText('Try again'));
  expect(onRetry).toHaveBeenCalled();
});
