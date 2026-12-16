import { callHttpFunction } from '../../services/httpFunctionClient';
import type { OfferedNetwork } from '../../../functions/src/networks';

export type { OfferedNetwork };

export interface NetworkOffer {
  /** There is a choice this person has not made yet. */
  ask: boolean;
  networks: OfferedNetwork[];
}

export const fetchNetworkOffer = () =>
  callHttpFunction<object, NetworkOffer>('networkChoice', { action: 'offer' });

export interface NetworkAnswer {
  network_ids: string[];
  /** Needed only when joining a network. */
  consent?: { agreed: true; terms_hash: string; directory_listing: boolean; share_details: boolean };
}

export const saveNetworkChoice = (answer: NetworkAnswer) =>
  callHttpFunction<object, { joined: string[]; left: string[] }>('networkChoice', { action: 'choose', ...answer });
