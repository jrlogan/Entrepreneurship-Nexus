import type { Ecosystem } from './types';

/**
 * Network lookups over the list the app has loaded.
 *
 * Networks are created in Firestore, so the list a screen should consult is
 * the hydrated one (`useEcosystems()`), not the sample networks in
 * `src/data/mockData.ts`. Screens that read the sample list showed a raw id —
 * or the wrong network — for any network that was created after the code was
 * written, such as a statewide network alongside a city one.
 */
export const findEcosystem = (
  ecosystems: readonly Ecosystem[],
  id?: string | null,
): Ecosystem | undefined => (id ? ecosystems.find((ecosystem) => ecosystem.id === id) : undefined);

/**
 * Display name for a network. When the network is not in the loaded list,
 * returns `fallback` if given, otherwise the id itself.
 */
export const ecosystemName = (
  ecosystems: readonly Ecosystem[],
  id?: string | null,
  fallback?: string,
): string => findEcosystem(ecosystems, id)?.name?.trim() || fallback || id || '';
