import React, { useEffect, useState } from 'react';
import { buildConsentTerms, type ConsentTerms } from '../../../functions/src/consent/terms';
import { BRAND, Choice, TermsSummary } from '../consent/ConsentParts';
import { saveNetworkChoice, type NetworkAnswer, type OfferedNetwork } from './networkChoiceApi';

/**
 * Which networks to be in. Shown at first sign-in to someone whose
 * organizations belong to more than one, and from their network choices
 * afterwards. Every network starts ticked except one they have left.
 */
export const NetworkChoiceGate = ({ networks, onSaved, onCancel, save = saveNetworkChoice }: {
  networks: OfferedNetwork[];
  onSaved: () => void;
  /** Given when they opened this themselves; at first sign-in there is nothing to go back to. */
  onCancel?: () => void;
  save?: (answer: NetworkAnswer) => Promise<unknown>;
}) => {
  const [chosen, setChosen] = useState(() => new Set(networks.filter((n) => n.status !== 'left').map((n) => n.id)));
  const [terms, setTerms] = useState<ConsentTerms | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [directoryListing, setDirectoryListing] = useState(true);
  const [shareDetails, setShareDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void buildConsentTerms().then((next) => {
      if (cancelled) return;
      setTerms(next);
      setDirectoryListing(next.choices.directory_listing.default);
      setShareDetails(next.choices.share_details.default);
    });
    return () => { cancelled = true; };
  }, []);

  const joining = networks.filter((n) => chosen.has(n.id) && n.status !== 'joined');
  const leaving = networks.filter((n) => !chosen.has(n.id) && n.status === 'joined');
  const toggle = (id: string, on: boolean) => setChosen((prev) => {
    const next = new Set(prev);
    if (on) next.add(id); else next.delete(id);
    return next;
  });

  const submit = async () => {
    if (!terms) return;
    setBusy(true);
    setError('');
    try {
      await save({
        network_ids: networks.filter((n) => chosen.has(n.id)).map((n) => n.id),
        ...(joining.length ? {
          consent: { agreed: true, terms_hash: terms.terms_hash, directory_listing: directoryListing, share_details: shareDetails },
        } : {}),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Your choices could not be saved. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full bg-stone-50 px-4 py-10 text-gray-900">
      <div className="mx-auto w-full max-w-2xl rounded-2xl bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold leading-tight sm:text-3xl">Choose your networks</h1>
        <p className="mt-3 text-gray-700">
          The organizations you work with belong to these networks. Untick any you don’t want to be in. You can change this later.
        </p>

        <fieldset className="mt-5 space-y-3">
          <legend className="sr-only">Networks</legend>
          {networks.map((n) => (
            <div key={n.id} className="rounded-lg border border-gray-200 p-4">
              <Choice
                checked={chosen.has(n.id)}
                onChange={(on) => toggle(n.id, on)}
                label={n.name}
                help={[n.region, n.status === 'joined' ? 'You’re in this network' : n.status === 'left' ? 'You left this network' : ''].filter(Boolean).join(' · ')}
              />
            </div>
          ))}
        </fieldset>
        {chosen.size === 0 && <p role="alert" className="mt-3 text-sm text-red-700">Choose at least one network to continue.</p>}
        {leaving.length > 0 && (
          <p className="mt-3 text-sm text-gray-700">
            Leaving {leaving.map((n) => n.name).join(' and ')} stops sharing between organizations there. Each one you work with keeps working with you.
          </p>
        )}

        {terms && joining.length > 0 && (
          <>
            <TermsSummary terms={terms} />
            <fieldset className="mt-8 space-y-4 border-t border-gray-100 pt-6">
              <legend className="sr-only">Your choices in {joining.map((n) => n.name).join(' and ')}</legend>
              <p className="text-sm text-gray-600">Your answers here apply to {joining.map((n) => n.name).join(' and ')}.</p>
              <Choice checked={agreed} onChange={setAgreed} label={terms.choices.agree.label} required />
              <Choice checked={directoryListing} onChange={setDirectoryListing} label={terms.choices.directory_listing.label} help={terms.choices.directory_listing.help} />
              <Choice checked={shareDetails} onChange={setShareDetails} label={terms.choices.share_details.label} help={terms.choices.share_details.help} />
            </fieldset>
          </>
        )}

        {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            disabled={!terms || busy || chosen.size === 0 || (joining.length > 0 && !agreed)}
            onClick={() => void submit()}
            className={`rounded-lg px-5 py-2.5 font-semibold text-white disabled:opacity-40 ${BRAND}`}
          >
            {busy ? 'Saving…' : 'Save and continue'}
          </button>
          {onCancel && (
            <button type="button" disabled={busy} onClick={onCancel} className="rounded-lg border border-gray-300 px-5 py-2.5 font-semibold text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
