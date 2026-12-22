import { describe, expect, it } from 'vitest';
import type { Organization } from '../organizations/types';
import { mergeOrganizationsAcrossNetworks, networkForIntroduction, signedInNetwork } from './acrossNetworks';

const org = (signed?: boolean) => ({ id: 'mh', name: 'MakeHaven', _compact_signed: signed }) as Organization;

describe('mergeOrganizationsAcrossNetworks', () => {
  it('keeps the membership status of each network, whichever loads last', () => {
    for (const order of [['city', 'state'], ['state', 'city']]) {
      const [merged, ...rest] = mergeOrganizationsAcrossNetworks(
        order.map((ecosystemId) => ({ ecosystemId, organizations: [org(ecosystemId === 'city')] })));
      expect(rest).toEqual([]);
      expect(signedInNetwork(merged, 'city')).toBe(true);
      expect(signedInNetwork(merged, 'state')).toBe(false);
      expect(signedInNetwork(merged)).toBe(true);
    }
  });

  it('leaves ventures without a membership status', () => {
    const [merged] = mergeOrganizationsAcrossNetworks([{ ecosystemId: 'city', organizations: [org()] }]);
    expect(signedInNetwork(merged, 'city')).toBeUndefined();
  });
});

describe('networkForIntroduction', () => {
  const networks = [{ id: 'city', name: 'City' }, { id: 'state', name: 'State' }];

  it('uses a network where the partner can receive it, not just the current one', () => {
    expect(networkForIntroduction(networks, { ecosystem_ids: ['city', 'state'] }, (id) => id === 'state', 'city')?.id).toBe('state');
  });
  it('prefers the current network when both work', () => {
    expect(networkForIntroduction(networks, { ecosystem_ids: ['city', 'state'] }, () => true, 'state')?.id).toBe('state');
  });
  it('finds none where the venture is not filed', () => {
    expect(networkForIntroduction(networks, { ecosystem_ids: ['city'] }, (id) => id === 'state')).toBeUndefined();
  });
});
