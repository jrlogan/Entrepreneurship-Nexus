import React, { useState } from 'react';
import type { ConsentTerms } from '../../../functions/src/consent/terms';

/** Pieces shared by the hosted consent page and the sign-in network choice. */

export const BRAND = 'bg-[#8b1919] hover:bg-[#710a0a]';

/** What is always, sometimes and never shared, with the full terms on request. */
export const TermsSummary = ({ terms }: { terms: ConsentTerms }) => {
  const [showFullText, setShowFullText] = useState(false);
  const { summary, documents } = terms;
  return (
    <>
      <div className="mt-6 space-y-3">
        <SummaryRow tone="always" title="Always shared, with organizations you work with" body={summary.always} />
        <SummaryRow tone="choice" title="Your choice" body={summary.choice} />
        <SummaryRow tone="never" title="Never shared" body={summary.never} />
      </div>

      <button
        type="button"
        onClick={() => setShowFullText((v) => !v)}
        className="mt-5 text-sm font-semibold text-[#8b1919] underline-offset-2 hover:underline"
        aria-expanded={showFullText}
      >
        {showFullText ? 'Hide the full terms' : 'Read the full terms'}
      </button>
      {showFullText && (
        <div className="mt-3 max-h-96 space-y-6 overflow-y-auto rounded-lg border border-gray-200 p-4">
          {documents.map((docItem) => (
            <section key={docItem.type}>
              <h2 className="font-semibold">{docItem.title} <span className="text-xs font-normal text-gray-500">version {docItem.version}</span></h2>
              {docItem.sections.map((section) => (
                <div key={section.heading} className="mt-3">
                  <h3 className="text-sm font-semibold text-gray-800">{section.heading}</h3>
                  <p className="text-sm leading-6 text-gray-700">{section.body}</p>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}
    </>
  );
};

const SummaryRow = ({ tone, title, body }: { tone: 'always' | 'choice' | 'never'; title: string; body: string }) => {
  const marker = tone === 'always' ? '●' : tone === 'choice' ? '◐' : '○';
  return (
    <div className="flex gap-3 rounded-lg bg-stone-50 p-3">
      <span aria-hidden className="mt-0.5 text-[#8b1919]">{marker}</span>
      <div>
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-sm text-gray-700">{body}</div>
      </div>
    </div>
  );
};

export const Choice = ({ checked, onChange, label, help, required }: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  help?: string;
  required?: boolean;
}) => (
  <label className="flex cursor-pointer items-start gap-3">
    <input
      type="checkbox"
      className="mt-1 h-4 w-4 accent-[#8b1919]"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
    />
    <span>
      <span className="text-sm font-medium text-gray-900">{label}{required && <span className="text-[#8b1919]"> *</span>}</span>
      {help && <span className="block text-xs text-gray-500">{help}</span>}
    </span>
  </label>
);
