import React, { createContext, useContext, ReactNode } from 'react';
import { AppRepos } from './repos';
import { ViewerContext } from '../domain/access/policy';
import type { Ecosystem } from '../domain/ecosystems/types';

interface AppContextValue {
  repos: AppRepos;
  viewer: ViewerContext;
  ecosystems?: Ecosystem[];
}

const AppDataContext = createContext<AppContextValue | null>(null);

export const AppDataProvider = ({ repos, viewer, ecosystems, children }: { repos: AppRepos, viewer: ViewerContext, ecosystems?: Ecosystem[], children?: ReactNode }) => {
  return (
    <AppDataContext.Provider value={{ repos, viewer, ecosystems }}>
      {children}
    </AppDataContext.Provider>
  );
};

export const useRepos = (): AppRepos => {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error('useRepos must be used within an AppDataProvider');
  }
  return context.repos;
};

export const useViewer = (): ViewerContext => {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error('useViewer must be used within an AppDataProvider');
  }
  return context.viewer;
};

/**
 * The networks the app has loaded — the Firestore list once it is hydrated,
 * so a network created after the code was written (a statewide network next
 * to a city one, say) is named and selectable like any other. Use this
 * instead of importing the sample networks from `mockData`.
 */
export const useEcosystems = (): Ecosystem[] => {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error('useEcosystems must be used within an AppDataProvider');
  }
  return context.ecosystems ?? context.repos.ecosystems.getAll();
};
