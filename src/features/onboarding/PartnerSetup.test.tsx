import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { PartnerSetup } from './PartnerSetup';

for (const partner of [false, true]) {
  for (const path of ['Use Nexus', 'Connect your CRM', 'Use both']) {
    it(`shows ${path} tasks for ${partner ? 'referral partners' : 'members'}`, () => {
      const navigate = vi.fn();
      const openGuide = vi.fn();
      const props = { partner, navigate, openGuide, admin: true, scope: JSON.stringify([partner, path]) };
      const view = render(<PartnerSetup {...props} />);
      fireEvent.click(screen.getByText(path));
      expect(!!screen.queryByText('Open the integration guide')).toBe(path !== 'Use Nexus');
      expect(!!screen.queryByText(/server-side partner API key/)).toBe(path !== 'Use Nexus');
      expect(!!screen.queryByText(/separate coaching key/)).toBe(!partner && path === 'Use both');
      expect(!!screen.queryByText('Open Coaching')).toBe(!partner && path !== 'Connect your CRM');
      expect(!!screen.queryByText(/destination lookup/)).toBe(!partner && path !== 'Use Nexus');
      expect(navigate).not.toHaveBeenCalled();
      expect(openGuide).not.toHaveBeenCalled();
      fireEvent.click(screen.getAllByRole('checkbox')[0]);
      view.unmount();
      const restored = render(<PartnerSetup {...props} />);
      expect(screen.getByText(path).closest('button')?.getAttribute('aria-pressed')).toBe('true');
      expect((screen.getAllByRole('checkbox')[0] as HTMLInputElement).checked).toBe(true);
      fireEvent.click(screen.getByText('Open Referrals'));
      expect(navigate).toHaveBeenCalledWith('referrals');
      restored.unmount();
    });
  }
}
it('keeps staff tasks separate from admin controls and permits switching', () => {
  render(<PartnerSetup scope="staff" admin={false} partner={false} openGuide={vi.fn()} navigate={vi.fn()} />);
  expect(screen.queryByRole('checkbox')).toBeNull();
  fireEvent.click(screen.getByText('Use both'));
  expect(screen.queryByText('Invite staff')).toBeNull();
  expect(screen.getByText(/Ask your admin/)).toBeTruthy();
  fireEvent.click(screen.getByText('Use Nexus'));
  expect(screen.queryByText(/integration guide/)).toBeNull();
});

it('lets a member connect only the summary feed', () => {
  render(<PartnerSetup scope="summaries" admin partner={false} openGuide={vi.fn()} />);
  fireEvent.click(screen.getByText('Use both'));
  fireEvent.click(screen.getByLabelText(/Only copy coaching summaries/));
  expect(screen.queryByText(/server-side partner API key/)).toBeNull();
  expect(screen.getByText(/separate coaching key/)).toBeTruthy();
});

for (const partner of [false, true]) {
  it(`starts the pilot in Nexus and respects a later CRM choice (referral partner: ${partner})`, () => {
    const props = { scope: 'pilot-' + partner, startInNexus: true, partner, admin: true, openGuide: vi.fn(), navigate: vi.fn() };
    const first = render(<PartnerSetup {...props} />);
    expect(screen.getByRole('button', { name: /Use Nexus/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Open Referrals')).toBeTruthy();
    expect(!!screen.queryByText(/empty until/)).toBe(partner);
    expect(screen.queryByText(/integration guide/)).toBeNull();
    expect(localStorage.getItem(props.scope)).toBeNull();
    fireEvent.click(screen.getByText('Connect your CRM'));
    first.unmount();
    render(<PartnerSetup {...props} />);
    expect(screen.getByRole('button', { name: /Connect your CRM/ })).toHaveAttribute('aria-pressed', 'true');
    expect(props.openGuide).not.toHaveBeenCalled();
    expect(props.navigate).not.toHaveBeenCalled();
  });
}
