import { describe, expect, it } from 'vitest';
import { getActiveOrganizationAffiliations, getAllOrganizationAffiliations } from './affiliations';
import type { Person } from './types';

// What the network view sends for a person another organization listed in the
// directory: the directory fields only, so no `memberships`.
const directoryPerson = {
  id: 'person_1',
  first_name: 'Ada',
  last_name: 'Founder',
  organization_id: 'org_other',
  system_role: 'entrepreneur',
} as unknown as Person;

describe('getAllOrganizationAffiliations', () => {
  it('does not throw for a person without memberships', () => {
    expect(getAllOrganizationAffiliations(directoryPerson)).toEqual([
      expect.objectContaining({
        organization_id: 'org_other',
        relationship_type: 'founder',
        status: 'active',
        ecosystem_ids: [],
      }),
    ]);
  });

  it('keeps the ecosystems of memberships in the primary organization', () => {
    const person = {
      ...directoryPerson,
      memberships: [
        { organization_id: 'org_other', ecosystem_id: 'eco_a' },
        { organization_id: 'org_elsewhere', ecosystem_id: 'eco_b' },
      ],
    } as unknown as Person;
    expect(getAllOrganizationAffiliations(person)[0].ecosystem_ids).toEqual(['eco_a']);
  });

  it('returns nothing for no person', () => {
    expect(getAllOrganizationAffiliations(null)).toEqual([]);
    expect(getActiveOrganizationAffiliations(undefined)).toEqual([]);
  });
});
