import type { SystemRole } from './types';

interface MembershipLike {
  ecosystem_id: string;
  organization_id?: string | null;
  system_role: SystemRole;
}

const isPersonal = (membership: MembershipLike) =>
  membership.system_role === 'entrepreneur' && !membership.organization_id;

/**
 * Drops a personal entrepreneur membership when the same person also has a
 * staff membership in the same network.
 *
 * Accepting a staff invitation already retires the personal one on the server,
 * but a partner system that later pushes that staff member as a contact
 * (typically someone testing with their own email address) could bring it
 * back. The app takes a person's role in a network from the first membership
 * it finds there, so the leftover hid every partner screen from an
 * organization's admin. Memberships in other networks are not affected.
 */
export const withoutRedundantPersonalMemberships = <T extends MembershipLike>(memberships: readonly T[]): T[] =>
  memberships.filter((membership) => !isPersonal(membership) || !memberships.some((other) =>
    other.ecosystem_id === membership.ecosystem_id && !isPersonal(other)
  ));
