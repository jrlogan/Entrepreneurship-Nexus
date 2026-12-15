import { useEffect, useRef } from 'react';
import type { ViewMode } from './types';

// Automatic onboarding is a first-visit prompt. Never let a delayed signature
// lookup override an explicit visit to the agreements or the integration guide.
export function useJoiningNavigation(view: ViewMode, needsAgreements: boolean,
  openAgreements: () => void, refresh: () => void) {
  const prompted = useRef(false);
  const refreshPending = useRef(false);
  useEffect(() => {
    if (view === 'join_network' || view === 'integration') {
      prompted.current = true;
      return;
    }
    if (refreshPending.current) {
      refreshPending.current = false;
      refresh();
    }
    if (needsAgreements && !prompted.current) {
      prompted.current = true;
      openAgreements();
    }
  }, [view, needsAgreements, openAgreements, refresh]);

  // Clearing the directory unmounts the completion button. The guide reads
  // directly from the invalidated repo, so refresh the lists when leaving it.
  return () => { refreshPending.current = true; };
}
