import React from 'react';
import type { SignupNetwork } from './signupNetworksApi';

const label = (network: SignupNetwork) =>
  network.region && !network.name.includes(network.region) ? `${network.name} (${network.region})` : network.name;

/**
 * Which network a new account joins. With one network there is nothing to
 * choose, so it is stated; a menu appears only when there is a real choice.
 */
export const NetworkField = ({ networks, value, failed, onChange, onRetry }: {
  /** null while the list is loading */
  networks: SignupNetwork[] | null;
  value: string;
  failed: boolean;
  onChange: (id: string) => void;
  onRetry: () => void;
}) => {
  if (failed) {
    return (
      <div role="alert" className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 sm:col-span-2">
        We could not load the networks you can join.{' '}
        <button type="button" className="font-medium underline" onClick={onRetry}>Try again</button>
      </div>
    );
  }
  if (networks && networks.length > 1) {
    return (
      <label className="block sm:col-span-2">
        <span className="text-xs font-medium text-slate-600">Network you are joining</span>
        <select className="mt-1 block w-full rounded border border-slate-300 px-3 py-2" value={value} onChange={(event) => onChange(event.target.value)}>
          {networks.map((network) => <option key={network.id} value={network.id}>{label(network)}</option>)}
        </select>
      </label>
    );
  }
  return (
    <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700 sm:col-span-2">
      <div className="text-xs font-medium text-slate-600">Network you are joining</div>
      <div className="mt-1">{!networks ? 'Loading…' : networks[0] ? label(networks[0]) : 'No network is open for sign-up yet.'}</div>
    </div>
  );
};
