import type { Organization } from '../organizations/types';

type NetworkRow = { id: string; name: string };

/**
 * One organization list from several networks' lists.
 *
 * Whether an organization has signed is decided per network, so merging keeps
 * the answer for each one in `_signed_in`. Keeping only the last list's
 * answer showed members as "listed only", or the reverse.
 */
export const mergeOrganizationsAcrossNetworks = <T extends Organization>(
  lists: Array<{ ecosystemId: string; organizations: T[] }>,
): T[] => {
  const byId = new Map<string, T>();
  for (const { ecosystemId, organizations } of lists) {
    for (const org of organizations) {
      const seen = byId.get(org.id);
      const signedIn = [...(seen?._signed_in || []), ...(org._compact_signed ? [ecosystemId] : [])];
      byId.set(org.id, {
        ...(seen || org),
        // Undefined means "not a support organization", which holds everywhere.
        ...(org._compact_signed === undefined ? {} : { _signed_in: signedIn, _compact_signed: signedIn.length > 0 }),
      });
    }
  }
  return Array.from(byId.values());
};

/** Whether an organization has signed in one network, or in any when none is given. */
export const signedInNetwork = (
  org: Pick<Organization, '_signed_in' | '_compact_signed'>,
  ecosystemId?: string,
): boolean | undefined =>
  org._signed_in && ecosystemId ? org._signed_in.includes(ecosystemId) : org._compact_signed;

/**
 * The network to send a founder's introduction through: one they are in, that
 * their venture is filed under, and where the partner can receive it. The
 * preferred network wins when it qualifies.
 */
export const networkForIntroduction = <N extends NetworkRow>(
  networks: readonly N[],
  venture: Pick<Organization, 'ecosystem_ids'>,
  canReceiveIn: (ecosystemId: string) => boolean,
  preferredId?: string,
): N | undefined => {
  const usable = networks.filter((n) => venture.ecosystem_ids?.includes(n.id) && canReceiveIn(n.id));
  return usable.find((n) => n.id === preferredId) || usable[0];
};
