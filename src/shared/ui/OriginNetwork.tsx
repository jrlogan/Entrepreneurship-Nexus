import React from 'react';
import { useEcosystems, useViewer } from '../../data/AppDataContext';
import { ecosystemName } from '../../domain/ecosystems/lookup';

/** Labels a record that was logged in a different network from the one being viewed. */
export const OriginNetwork = ({ record }: { record: { ecosystem_id?: string } }) => {
  const ecosystems = useEcosystems();
  const viewer = useViewer();
  if (!record.ecosystem_id || record.ecosystem_id === viewer.ecosystemId) return null;
  return (
    <span className="inline-block rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-xs font-medium text-sky-900">
      From {ecosystemName(ecosystems, record.ecosystem_id, 'another network')}
    </span>
  );
};
