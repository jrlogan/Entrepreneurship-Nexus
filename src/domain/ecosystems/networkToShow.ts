import type { Person } from '../people/types';

/**
 * The network to show someone who asked for `requested` (from the switcher or
 * a link). People see the networks they belong to. A platform admin runs all
 * of them, including ones created after their own membership, so they keep
 * whichever they chose.
 */
export const networkToShow = (
  person: Pick<Person, 'system_role'> & Partial<Pick<Person, 'memberships' | 'ecosystem_id'>>,
  requested: string,
  fallback = requested,
): string => {
  if (requested && person.system_role === 'platform_admin') return requested;
  if (person.memberships?.some((m) => m.ecosystem_id === requested)) return requested;
  return person.memberships?.[0]?.ecosystem_id || person.ecosystem_id || fallback;
};
