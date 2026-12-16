import { describe, expect, it } from 'vitest';
import { networkToShow } from './networkToShow';
import type { SystemRole } from '../people/types';

const person = (system_role: SystemRole, ...networks: string[]) => ({
  system_role,
  ecosystem_id: networks[0] || '',
  memberships: networks.map((ecosystem_id) => ({ ecosystem_id, system_role, joined_at: '' })),
});

describe('networkToShow', () => {
  it('lets a platform admin stay on a network they have no membership in', () => {
    expect(networkToShow(person('platform_admin', 'eco_a'), 'eco_b')).toBe('eco_b');
  });
  it('keeps everyone else to their own networks', () => {
    for (const role of ['eso_admin', 'ecosystem_manager', 'entrepreneur'] as const) {
      expect(networkToShow(person(role, 'eco_a', 'eco_c'), 'eco_b')).toBe('eco_a');
      expect(networkToShow(person(role, 'eco_a', 'eco_c'), 'eco_c')).toBe('eco_c');
    }
  });
  it('falls back when someone has no network yet', () => {
    expect(networkToShow(person('entrepreneur'), 'eco_b', 'eco_default')).toBe('eco_default');
  });
});
