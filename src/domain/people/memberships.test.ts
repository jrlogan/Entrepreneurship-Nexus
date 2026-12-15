import { describe, expect, it } from 'vitest';
import { withoutRedundantPersonalMemberships } from './memberships';

const personal = (ecosystem_id: string) => ({ ecosystem_id, organization_id: '', system_role: 'entrepreneur' as const });
const admin = (ecosystem_id: string) => ({ ecosystem_id, organization_id: 'org_ipf', system_role: 'eso_admin' as const });

describe('withoutRedundantPersonalMemberships', () => {
  it('keeps the staff membership when both exist in one network, whatever the order', () => {
    expect(withoutRedundantPersonalMemberships([personal('eco_a'), admin('eco_a')])).toEqual([admin('eco_a')]);
    expect(withoutRedundantPersonalMemberships([admin('eco_a'), personal('eco_a')])).toEqual([admin('eco_a')]);
  });

  it('keeps a personal membership in a different network', () => {
    const both = [personal('eco_b'), admin('eco_a')];
    expect(withoutRedundantPersonalMemberships(both)).toEqual(both);
  });

  it('leaves founders and network operators alone', () => {
    const operator = { ecosystem_id: 'eco_a', organization_id: '', system_role: 'platform_admin' as const };
    expect(withoutRedundantPersonalMemberships([personal('eco_a')])).toEqual([personal('eco_a')]);
    expect(withoutRedundantPersonalMemberships([operator])).toEqual([operator]);
  });
});
