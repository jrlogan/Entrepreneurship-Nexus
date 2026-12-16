/**
 * The networks a person can choose when they create an account.
 *
 * Network records are readable only by signed-in users, but someone signing
 * up is not signed in yet. This is the public part of those records — name
 * and region — so the sign-up screen offers the networks that exist, under
 * the names they have now, rather than a list compiled into the web app.
 */
export type SignupNetwork = { id: string; name: string; region: string };

/** `new`: not answered yet. `joined`: agreed to its terms. `left`: opted out. */
export type NetworkStatus = 'new' | 'joined' | 'left';

/** A network offered to a signed-in person (see networkChoice.ts). */
export type OfferedNetwork = SignupNetwork & { status: NetworkStatus };

type NetworkRecord = { id: string; data: Record<string, unknown> | undefined };

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * `hidden_from_signup` leaves a network out of the list without closing it:
 * invitations to it still work.
 */
export const signupNetworks = (records: NetworkRecord[]): SignupNetwork[] =>
  records
    .filter(({ data }) => data?.hidden_from_signup !== true && text(data?.name) !== '')
    .map(({ id, data }) => ({ id, name: text(data?.name), region: text(data?.region) }))
    .sort((a, b) => a.name.localeCompare(b.name));
