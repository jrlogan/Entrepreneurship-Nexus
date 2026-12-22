import { CoachingView } from '../features/coaching/CoachingView';

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Organization, 
  Person,
  Interaction,
  InteractionType,
  SystemRole,
  Referral,
  Ecosystem,
  Service,
  ApiKey,
  EcosystemMembership
} from '../domain/types';
import { ViewerContext } from '../domain/access/policy';
import { getCapabilitiesForRole } from '../domain/access/policy'; // Imported helper
import { computeNavAccess } from '../domain/access/navAccess';
import { 
  ALL_ORGANIZATIONS,
  MOCK_PEOPLE,
  MOCK_INTERACTIONS,
  MOCK_REFERRALS,
  NEW_HAVEN_ECOSYSTEM,
  CT_MAKERSPACES_ECOSYSTEM,
  ALL_ECOSYSTEMS,
  NEXUS_ADMIN_ORG,
  MOCK_SERVICES,
  DARKSTAR_MARINE 
} from '../data/mockData';

// Repos & Context
import { AppRepos } from '../data/repos';
import { AppDataProvider } from '../data/AppDataContext';
import { setDocument } from '../services/firestoreClient';
import { callHttpFunction } from '../services/httpFunctionClient';

// Shared
import { Modal } from '../shared/ui/Components';

// Features
import { DashboardView } from '../features/dashboard/DashboardView';
import { DirectoryView } from '../features/directory/DirectoryView';
import { OrganizationDetailView } from '../features/directory/OrganizationDetailView';
import { AddOrgForm } from '../features/directory/AddOrgForm';
import { ContactsView } from '../features/people/ContactsView';
import { PersonDetailView } from '../features/people/PersonDetailView';
import { InteractionsView } from '../features/interactions/InteractionsView';
import { ReferralsView } from '../features/referrals/ReferralsView';
import { ReferralFormView } from '../features/referrals/ReferralFormView';
import { ReportsView } from '../features/reports/ReportsView';
import { DataQualityView } from '../features/admin/DataQualityView';
import { DataStandardsView } from '../features/admin/DataStandardsView';
import { APIConsoleView } from '../features/admin/APIConsoleView';
import { EcosystemConfigView } from '../features/admin/EcosystemConfigView';
import { UserManagementView } from '../features/admin/UserManagementView';
import { InboundIntakeView } from '../features/admin/InboundIntakeView';
import { PlatformAdminView } from '../features/admin/PlatformAdminView';
import { AdminAccessLogView } from '../features/admin/AdminAccessLogView';
import { AuthGateView } from '../features/auth/AuthGateView';
import { AgreementGate } from '../shared/ui/AgreementGate';
import { NetworkChoiceGate } from '../features/auth/NetworkChoiceGate';
import { fetchNetworkOffer, type NetworkOffer } from '../features/auth/networkChoiceApi';
import { LinkedAccountBanner } from '../features/sso/LinkedAccountBanner';
import { MyVenturesView } from '../features/portal/MyVenturesView';
import { DemoWalkthrough } from '../features/onboarding/DemoWalkthrough';
import { IntegrationGuideView } from '../features/integration/IntegrationGuideView';
import { JoinNetworkView } from '../features/onboarding/JoinNetworkView';
import { membershipTierOf } from '../domain/agreements/types';
import { PartnersView } from '../features/admin/PartnersView';
import { getViewerSignatureStatus } from '../domain/agreements/orgEnforcement';

// App Shell
import { AppShell } from './AppShell';
import { ViewMode } from './types';
import { useJoiningNavigation } from './useJoiningNavigation';
import { CONFIG } from './config';
import { useAuthContext } from './AuthProvider';
import type { InviteSummary } from '../domain/auth/invites';
import { resolveSessionPerson } from '../domain/auth/resolveSessionPerson';
import { mergeOrganizationsAcrossNetworks } from '../domain/ecosystems/acrossNetworks';
import { networkToShow } from '../domain/ecosystems/networkToShow';
import { getActiveOrganizationAffiliations } from '../domain/people/affiliations';
import { isFirebaseEnabled } from '../services/firebaseApp';
import { signOutUser } from '../services/authService';

// Ecosystem data for config view (still static for now as it's config)
import { NEW_HAVEN_ECOSYSTEM as DEFAULT_ECO } from '../data/mockData';

const APP_VIEWS = new Set<ViewMode>([
  'dashboard', 'directory', 'detail', 'reports', 'contacts', 'person_detail',
  'coaching', 'interactions', 'referrals', 'referral_form', 'my_ventures', 'user_management', 'api_console', 'data_quality',
  'ecosystem_config', 'my_org', 'data_standards', 'inbound_intake', 'platform_admin', 'admin_access_log', 'integration',
  'join_network', 'partners',
]);

type RouteState = {
  view?: ViewMode;
  orgId?: string | null;
  personId?: string | null;
  tab?: string | undefined;
  ecosystemId?: string | null;
  inviteToken?: string | null;
};

const readRouteFromLocation = (): RouteState => {
  if (typeof window === 'undefined') {
    return {};
  }

  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view');
  return {
    view: viewParam && APP_VIEWS.has(viewParam as ViewMode) ? viewParam as ViewMode : undefined,
    orgId: params.get('org'),
    personId: params.get('person'),
    tab: params.get('tab') || undefined,
    ecosystemId: params.get('eco'),
    inviteToken: params.get('invite'),
  };
};

const writeRouteToLocation = (route: RouteState, mode: 'push' | 'replace' = 'push') => {
  if (typeof window === 'undefined') {
    return;
  }

  const params = new URLSearchParams();
  if (route.view) params.set('view', route.view);
  if (route.orgId) params.set('org', route.orgId);
  if (route.personId) params.set('person', route.personId);
  if (route.tab) params.set('tab', route.tab);
  if (route.ecosystemId) params.set('eco', route.ecosystemId);
  if (route.inviteToken) params.set('invite', route.inviteToken);

  const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
  if (mode === 'replace') {
    window.history.replaceState(route, '', nextUrl);
  } else {
    window.history.pushState(route, '', nextUrl);
  }
};

const App = () => {
  const { session, setResolvedSession } = useAuthContext();
  const initialRoute = readRouteFromLocation();
  // Initialize Repositories
  const [repos] = useState(() => new AppRepos());

  const [view, setView] = useState<ViewMode>(initialRoute.view || (CONFIG.IS_DEMO_MODE ? 'dashboard' : 'referrals'));
  const [dataVersion, setDataVersion] = useState(0); // Used to force refresh when sub-components update data
  
  // User Session
  const defaultDemoUser = MOCK_PEOPLE.find((person) => person.system_role === 'eso_admin') || MOCK_PEOPLE[0];
  const [demoUser, setDemoUser] = useState<Person>(defaultDemoUser);

  // Which personas the demo offers.
  //
  // The coach/mentor seat is deliberately out of scope: a mentor works in
  // their own ESO's system and their activity reaches the network through
  // the API, rather than holding an account in the shared node. Offering the
  // persona would imply a central seat the compact does not ask for.
  const demoPersonas = useMemo(
    () => MOCK_PEOPLE.filter((p) => p.system_role !== 'eso_coach'),
    []
  );
  const [resolvedAuthPerson, setResolvedAuthPerson] = useState<Person | null>(null);
  const [isResolvingAuthPerson, setIsResolvingAuthPerson] = useState(false);
  const [hasAttemptedPersonResolution, setHasAttemptedPersonResolution] = useState(false);
  const [pendingInviteToken] = useState<string>(() => {
    if (initialRoute.inviteToken) {
      return initialRoute.inviteToken;
    }
    if (typeof window === 'undefined') {
      return '';
    }
    try {
      return sessionStorage.getItem('pending_invite_token') || '';
    } catch {
      return '';
    }
  });
  const [pendingInviteSummary, setPendingInviteSummary] = useState<InviteSummary | null>(null);

  const shouldRequireAuth = isFirebaseEnabled() && !CONFIG.IS_DEMO_MODE;
  const activeUser = shouldRequireAuth ? resolvedAuthPerson : demoUser;

  useEffect(() => {
    if (!pendingInviteToken) {
      return;
    }
    try {
      sessionStorage.setItem('pending_invite_token', pendingInviteToken);
    } catch {
      // ignore storage failures
    }
  }, [pendingInviteToken]);

  useEffect(() => {
    if (!pendingInviteToken) {
      setPendingInviteSummary(null);
      return;
    }

    let cancelled = false;
    const loadInviteSummary = async () => {
      try {
        const summary = await callHttpFunction<{ token: string }, InviteSummary>('getInviteSummary', { token: pendingInviteToken });
        if (!cancelled) {
          setPendingInviteSummary(summary);
        }
      } catch {
        if (!cancelled) {
          setPendingInviteSummary(null);
        }
      }
    };

    void loadInviteSummary();
    return () => {
      cancelled = true;
    };
  }, [pendingInviteToken]);

  // Agreement gate — shown to users who have not yet accepted required agreements
  const [networkOffer, setNetworkOffer] = useState<NetworkOffer | null>(null);
  const [isChoosingNetworks, setIsChoosingNetworks] = useState(false);
  const [pendingAgreementType, setPendingAgreementType] = useState<import('../domain/agreements/types').AgreementType | null>(null);

  // Context Management
  const [currentEcosystemId, setCurrentEcosystemId] = useState<string>(initialRoute.ecosystemId || demoUser.memberships?.[0]?.ecosystem_id || DEFAULT_ECO.id);
  const [currentActingOrgId, setCurrentActingOrgId] = useState<string>(() => {
    try { return localStorage.getItem('acting_org_id') || ''; } catch { return ''; }
  });
  const switchActingOrg = React.useCallback((orgId: string) => {
    setCurrentActingOrgId(orgId);
    try { localStorage.setItem('acting_org_id', orgId); } catch { /* ignore */ }
  }, []);
  const activeMemberships = useMemo(() => activeUser?.memberships || [], [activeUser]);
  const currentMembership = activeMemberships.find(m => m.ecosystem_id === currentEcosystemId) || activeMemberships[0] || null;
  const currentRole = currentMembership?.system_role || activeUser?.system_role || 'entrepreneur';
  const activeOrganizationAffiliations = useMemo(
    () => getActiveOrganizationAffiliations(activeUser, currentEcosystemId),
    [activeUser, currentEcosystemId]
  );
  const currentOrgId = currentActingOrgId
    || currentMembership?.organization_id
    || activeOrganizationAffiliations[0]?.organization_id
    || activeUser?.organization_id
    || '';

  const [ecosystemOverrides, setEcosystemOverrides] = useState<Record<string, Partial<Ecosystem>>>(() => {
    // Seed from localStorage immediately (works in all environments)
    const initial: Record<string, Partial<Ecosystem>> = {};
    ALL_ECOSYSTEMS.forEach(eco => {
      try {
        const raw = localStorage.getItem(`eco_override_${eco.id}`);
        if (raw) initial[eco.id] = JSON.parse(raw);
      } catch {}
    });
    return initial;
  });
  // Ecosystems are hydrated from Firestore at boot so server-created
  // ecosystems (e.g. a federated demo ecosystem) appear in the UI instead of
  // being limited to the hardcoded ALL_ECOSYSTEMS seed list.
  const [availableEcosystemList, setAvailableEcosystemList] = useState<Ecosystem[]>(
    () => repos.ecosystems.getAll()
  );
  // Ecosystem config is readable only by signed-in users, so load it once the
  // session is authenticated (and again if the account changes). Loading at
  // boot ran before sign-in, failed on permissions, and left the app on the
  // hardcoded mock network list for every real user.
  useEffect(() => {
    if (shouldRequireAuth && !session.authUser) return;
    let active = true;
    repos.ecosystems.hydrate()
      .then((list) => { if (active) setAvailableEcosystemList([...list]); })
      .catch((error) => {
        // Don't swallow this: a permission error here means ecosystem config
        // and feature flags silently fall back to hardcoded mock defaults.
        console.error('Failed to load ecosystem config', error);
      });
    return () => { active = false; };
  }, [repos, shouldRequireAuth, session.authUser]);

  const baseEcosystem = availableEcosystemList.find(e => e.id === currentEcosystemId)
    || ALL_ECOSYSTEMS.find(e => e.id === currentEcosystemId)
    || DEFAULT_ECO;
  const override = ecosystemOverrides[currentEcosystemId] || {};
  const currentEcosystem: Ecosystem = {
    ...baseEcosystem,
    ...override,
    settings: {
      ...baseEcosystem.settings,
      ...(override.settings || {}),
      // Deep-merge feature_flags so a partial override doesn't wipe base flags.
      // Demo builds open the operator views too so visitors can explore
      // without an admin configuring the ecosystem first.
      feature_flags: CONFIG.IS_DEMO_MODE
        ? {
            data_quality: true,
            inbound_intake: true,
            notify_entrepreneurs: true,
          }
        : {
            ...(baseEcosystem.settings.feature_flags || {}),
            ...(override.settings?.feature_flags || {}),
          },
    },
  };
  const featureFlags = currentEcosystem.settings.feature_flags || {};
  const isPlatformAdmin = currentRole === 'platform_admin';
  const {
    canAccessDashboard,
    canAccessInteractions,
    canAccessReports,
    canAccessIntegrationGuide,
    canAccessPartners,
    canAccessApiConsole,
    canAccessDataQuality,
    canAccessDataStandards,
    canAccessInboundIntake,
  } = computeNavAccess(currentRole, featureFlags);
  const canAccessPlatformAdmin = isPlatformAdmin;

  useEffect(() => {
    if (!activeUser) {
      return;
    }

    setCurrentEcosystemId(networkToShow(activeUser, currentEcosystemId, DEFAULT_ECO.id));
  }, [activeUser, currentEcosystemId]);

  useEffect(() => {
    if (!activeUser) {
      return;
    }

    const isPrivilegedRole = ['platform_admin', 'ecosystem_manager'].includes(currentRole);

    if (activeOrganizationAffiliations.length === 0) {
      if (isPrivilegedRole) {
        return;
      }
      switchActingOrg('');
      return;
    }

    const validOrgIds = new Set(activeOrganizationAffiliations.map((affiliation) => affiliation.organization_id));
    // Privileged roles (platform_admin, ecosystem_manager) can act on behalf of any org in the
    // system — not just their direct affiliations — so trust whatever is stored in localStorage
    // rather than resetting to their primary org on every reload.
    if (!currentActingOrgId || (!isPrivilegedRole && !validOrgIds.has(currentActingOrgId))) {
      // Prefer: primary org → membership org → first affiliation
      const primaryOrgId = activeUser?.organization_id;
      const fallback =
        (primaryOrgId && validOrgIds.has(primaryOrgId) ? primaryOrgId : null)
        ?? (currentMembership?.organization_id && validOrgIds.has(currentMembership.organization_id) ? currentMembership.organization_id : null)
        ?? activeOrganizationAffiliations[0].organization_id;
      switchActingOrg(fallback);
    }
  }, [activeOrganizationAffiliations, activeUser, currentActingOrgId, currentMembership, currentRole, switchActingOrg]);

  useEffect(() => {
    if (CONFIG.IS_DEMO_MODE || !activeUser) {
      return;
    }

    if (currentRole === 'entrepreneur' && view === 'referrals') {
      setView('my_ventures');
      return;
    }

    if (currentRole !== 'entrepreneur' && (view === 'my_ventures' || (view === 'dashboard' && !canAccessDashboard))) {
      setView('referrals');
    }
  }, [activeUser, canAccessDashboard, currentRole, view]);

  // The networks an entrepreneur belongs to.
  //
  // A founder does not think in networks — they think about who is helping
  // them. Their history is therefore assembled across every network they
  // belong to, rather than being filtered to whichever one happens to be
  // selected. (Privacy is still decided per network; that choice lives in the
  // sharing controls, where the network is named explicitly.)
  const viewerEcosystemIds = useMemo(() => {
    const ids = (activeUser?.memberships || []).map((m) => m.ecosystem_id).filter(Boolean);
    if (!ids.includes(currentEcosystemId)) ids.push(currentEcosystemId);
    return Array.from(new Set(ids));
  }, [activeUser, currentEcosystemId]);

  const isEntrepreneurViewer = currentRole === 'entrepreneur';

  /**
   * Runs an ecosystem-scoped fetch across every network the viewer belongs to
   * and merges the results, de-duplicated by id. For non-entrepreneurs this is
   * a single call for the selected network, exactly as before.
   */
  const fetchAcrossViewerNetworks = React.useCallback(
    async <T extends { id: string }>(load: (ecosystemId: string) => Promise<T[]>): Promise<T[]> => {
      const scopes = isEntrepreneurViewer ? viewerEcosystemIds : [currentEcosystemId];
      const results = await Promise.all(
        scopes.map((id) => load(id).catch(() => [] as T[]))
      );
      const byId = new Map<string, T>();
      results.flat().forEach((row) => { if (row?.id) byId.set(row.id, row); });
      return Array.from(byId.values());
    },
    [isEntrepreneurViewer, viewerEcosystemIds, currentEcosystemId]
  );

  const viewerContext: ViewerContext | null = useMemo(() => {
    if (!activeUser) {
      return null;
    }

    return {
      personId: activeUser.id,
      orgId: currentOrgId,
      role: currentRole,
      ecosystemId: currentEcosystemId,
      capabilities: getCapabilitiesForRole(currentRole),
    };
  }, [activeUser, currentOrgId, currentRole, currentEcosystemId]);


  useEffect(() => {
    if (!session.authUser) {
      setIsResolvingAuthPerson(false);
      setResolvedAuthPerson(null);
      return;
    }

    let cancelled = false;

    const syncSessionUser = async () => {
      setIsResolvingAuthPerson(true);
      try {
        const resolvedFirebasePerson = await resolveSessionPerson(session.authUser?.uid, session.authUser?.email);
        if (cancelled) {
          return;
        }

        // Mock-data fallback: only meaningful in demo/non-Firebase mode.
        // Calling repos.people.getAll() against Firestore lists the whole
        // /people collection, which the security rules deny for any non-admin
        // user — and that throw used to escape this try (no catch, only a
        // finally), preventing setResolvedAuthPerson from running and leaving
        // every entrepreneur stuck on the "Complete Your Profile" screen.
        let matchedUser = resolvedFirebasePerson;
        if (!matchedUser && (CONFIG.IS_DEMO_MODE || !isFirebaseEnabled()) && session.authUser?.email) {
          const fallbackMockPeople = await repos.people.getAllDemoPersonas();
          const target = session.authUser.email.toLowerCase();
          matchedUser = fallbackMockPeople.find(person => person.email.toLowerCase() === target) || null;
        }
        setResolvedAuthPerson(matchedUser || null);
        if (matchedUser?.memberships?.length) {
          setCurrentEcosystemId(prev => networkToShow(matchedUser, prev));
        }

        // Auto-accept any pending invite for already-authenticated users
        if (matchedUser) {
          try {
            if (pendingInviteToken) {
              await callHttpFunction('acceptInvite', { token: pendingInviteToken });
              sessionStorage.removeItem('pending_invite_token');
            }
          } catch { /* non-fatal — invite may already be accepted or expired */ }

          // Someone whose organizations belong to several networks chooses
          // which to be in. That screen records their agreement too, so the
          // single-network agreement check below waits for it.
          if (!CONFIG.IS_DEMO_MODE && isFirebaseEnabled() && matchedUser.system_role === 'entrepreneur') {
            const offer = await fetchNetworkOffer().catch(() => null);
            if (cancelled) return;
            setNetworkOffer(offer);
            if (offer?.ask) {
              setIsChoosingNetworks(true);
              return;
            }
          }

          // Check agreement acceptance for roles that require it
          if (!CONFIG.IS_DEMO_MODE && isFirebaseEnabled() && session.authUser?.uid) {
            try {
              const { REQUIRED_AGREEMENTS } = await import('../domain/agreements/types');
              const { FirebaseAgreementsRepo } = await import('../data/repos/firebase/agreements');
              const effectiveEcosystemId = matchedUser.memberships?.some((m) => m.ecosystem_id === currentEcosystemId)
                ? currentEcosystemId
                : (matchedUser.memberships?.[0]?.ecosystem_id || currentEcosystemId || 'default');
              const required = REQUIRED_AGREEMENTS[matchedUser.system_role] || [];
              if (required.length > 0) {
                const repo = new FirebaseAgreementsRepo();
                const accepted = await repo.getAcceptedTypes(session.authUser.uid, effectiveEcosystemId);
                const missing = required.find((type) => !accepted.has(type));
                setPendingAgreementType(missing || null);
              }
            } catch { /* non-fatal — don't block access if check fails */ }
          }
        }
      } finally {
        if (!cancelled) {
          setIsResolvingAuthPerson(false);
          setHasAttemptedPersonResolution(true);
        }
      }
    };

    void syncSessionUser();

    return () => {
      cancelled = true;
    };
  }, [currentEcosystemId, pendingInviteToken, repos, session.authUser]);

  useEffect(() => {
    if (shouldRequireAuth && session.authUser && isResolvingAuthPerson) {
      return;
    }

    setResolvedSession({
      person: activeUser,
      memberships: activeMemberships,
      activeEcosystemId: activeUser ? currentEcosystemId : null,
      activeOrgId: activeUser ? currentOrgId : null,
      viewer: activeUser ? viewerContext : null,
    });
  }, [activeMemberships, activeUser, currentEcosystemId, currentOrgId, isResolvingAuthPerson, session.authUser, setResolvedSession, shouldRequireAuth, viewerContext]);

  // Fetch Scoped Data based on Current Ecosystem AND Permissions
  // Dependent on dataVersion to trigger re-fetch/re-render when data changes
  const [organizations, setOrganizations] = useState<(Organization & { _access: { level: 'basic' | 'detailed', reason: string } })[]>([]);
  const [loadingOrganizations, setLoadingOrganizations] = useState(true);
  const [archivedOrganizations, setArchivedOrganizations] = useState<Organization[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [services, setServices] = useState<Service[]>([]);

  useEffect(() => {
    let cancelled = false;
    setOrganizations([]);
    setLoadingOrganizations(!!viewerContext);
    if (viewerContext) {
      // Not fetchAcrossViewerNetworks: the same organization comes back from
      // several networks, with a different membership status in each.
      Promise.all((isEntrepreneurViewer ? viewerEcosystemIds : [currentEcosystemId]).map(async (ecosystemId) => ({
        ecosystemId,
        organizations: await repos.organizations.getAll({ ...viewerContext, ecosystemId }, ecosystemId).catch((error) => {
          console.error('Failed to load organizations', ecosystemId, error);
          return [];
        }),
      })))
        .then(mergeOrganizationsAcrossNetworks)
        .then(rows => { if (!cancelled) setOrganizations(rows); })
        .catch(() => { if (!cancelled) setOrganizations([]); })
        .finally(() => { if (!cancelled) setLoadingOrganizations(false); });
      // Archived records are an operator tool (restoring after a bad merge).
      const canSeeArchived = ['platform_admin', 'ecosystem_manager'].includes(currentRole);
      if (canSeeArchived && repos.organizations.getArchived) {
        repos.organizations.getArchived(currentEcosystemId)
          .then(setArchivedOrganizations)
          .catch(() => setArchivedOrganizations([]));
      }
    }
    return () => { cancelled = true; };
  }, [repos, viewerContext, currentEcosystemId, dataVersion, currentRole, isEntrepreneurViewer, viewerEcosystemIds]);

  useEffect(() => {
    if (viewerContext) {
      fetchAcrossViewerNetworks((ecosystemId) =>
        repos.people.getAll({ ...viewerContext, ecosystemId }, ecosystemId)
      ).then(setPeople).catch((error) => {
        console.error('Failed to load people', error);
      });
    }
  }, [repos, viewerContext, currentEcosystemId, dataVersion, fetchAcrossViewerNetworks]);

  useEffect(() => {
    if (viewerContext) {
      fetchAcrossViewerNetworks((ecosystemId) =>
        repos.interactions.getAll({ ...viewerContext, ecosystemId }, ecosystemId)
      ).then(setInteractions).catch((error) => {
        console.error('Failed to load interactions', error);
      });
    }
  }, [repos, viewerContext, currentEcosystemId, dataVersion, fetchAcrossViewerNetworks]);

  useEffect(() => {
    if (viewerContext) {
      fetchAcrossViewerNetworks((ecosystemId) =>
        repos.referrals.getAll({ ...viewerContext, ecosystemId })
      ).then(setReferrals).catch((error) => {
        console.error('Failed to load referrals', error);
      });
    }
  }, [repos, viewerContext, dataVersion, fetchAcrossViewerNetworks]);

  useEffect(() => {
    if (!viewerContext) {
      return;
    }

    fetchAcrossViewerNetworks((ecosystemId) =>
      repos.services.getAll({ ...viewerContext, ecosystemId }, ecosystemId)
    ).then(setServices).catch((error) => {
      console.error('Failed to load participation', error);
    });
  }, [repos, dataVersion, viewerContext, fetchAcrossViewerNetworks]);
  
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(initialRoute.orgId || null);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(initialRoute.personId || null);
  const [selectedTab, setSelectedTab] = useState<string | undefined>(initialRoute.tab);
  const [isAddOrgOpen, setIsAddOrgOpen] = useState(false);
  const [addOrgError, setAddOrgError] = useState<string | null>(null);
  const [isSwitchUserOpen, setIsSwitchUserOpen] = useState(false);
  const [showDemo, setShowDemo] = useState(CONFIG.IS_DEMO_MODE);
  const selectedOrganization = selectedOrgId ? organizations.find((organization) => organization.id === selectedOrgId) || null : null;
  const myOrganization = currentOrgId ? organizations.find((organization) => organization.id === currentOrgId) || null : null;

  // Signature check lives here, after myOrganization, because the tier decides which agreements count.
  // Has the acting organization signed the network's agreements here? Until
  // it has, the server shows it only its own records and issues no API key;
  // its staff see a banner and its admin is taken to the joining steps.
  const [signature, setSignature] = useState<{ scope: string; status: 'signed' | 'unsigned' } | null>(null);
  const [signatureVersion, setSignatureVersion] = useState(0);
  const tier = membershipTierOf(myOrganization);
  const signatureScope = JSON.stringify([activeUser?.id, currentOrgId, currentEcosystemId, tier, signatureVersion]);
  const orgSignature = signature?.scope === signatureScope ? signature.status : 'unknown';
  const isEsoRole = ['eso_admin', 'eso_staff', 'eso_coach'].includes(currentRole);
  useEffect(() => {
    // Platform admins acting for a support organization get the same check,
    // so the operator's own organization can join like any partner.
    if (!(isEsoRole || isPlatformAdmin) || !currentOrgId || !myOrganization) {
      setSignature(null);
      return;
    }
    let cancelled = false;
    getViewerSignatureStatus({ viewerOrgId: currentOrgId, ecosystemId: currentEcosystemId, tier })
      .then((status) => { if (!cancelled) setSignature({ scope: signatureScope, status: status.signed ? 'signed' : 'unsigned' }); })
      .catch(() => { if (!cancelled) setSignature(null); });
    return () => { cancelled = true; };
  }, [isEsoRole, isPlatformAdmin, currentOrgId, currentEcosystemId, signatureScope, tier, myOrganization]);
  const actingOrganizations = useMemo(
    () => activeOrganizationAffiliations.map((affiliation) => ({
      ...affiliation,
      name: organizations.find((organization) => organization.id === affiliation.organization_id)?.name || affiliation.organization_id,
    })),
    [activeOrganizationAffiliations, organizations]
  );
  const selectedPerson = selectedPersonId
    ? people.find((person) => person.id === selectedPersonId)
      || (activeUser?.id === selectedPersonId ? activeUser : null)
    : null;

  const applyRoute = (route: RouteState, mode: 'push' | 'replace' = 'push') => {
    if (route.view) setView(route.view);
    setSelectedOrgId(route.orgId ?? null);
    setSelectedPersonId(route.personId ?? null);
    setSelectedTab(route.tab);
    if (route.ecosystemId) {
      setCurrentEcosystemId(route.ecosystemId);
    }
    writeRouteToLocation({
      view: route.view,
      orgId: route.orgId ?? undefined,
      personId: route.personId ?? undefined,
      tab: route.tab,
      ecosystemId: route.ecosystemId ?? currentEcosystemId,
      inviteToken: pendingInviteToken || undefined,
    }, mode);
  };

  const handleNavigate = (nextView: ViewMode) => {
    applyRoute({ view: nextView, ecosystemId: currentEcosystemId }, 'push');
  };

  const navigateToOrg = (id: string, tab?: string) => {
    applyRoute({ view: 'detail', orgId: id, tab, ecosystemId: currentEcosystemId }, 'push');
  };

  const navigateToPerson = (id: string) => {
    applyRoute({ view: 'person_detail', personId: id, ecosystemId: currentEcosystemId }, 'push');
  };
  const refreshData = () => setDataVersion(v => v + 1);

  useEffect(() => {
    const onPopState = () => {
      const route = readRouteFromLocation();
      setView(route.view || (CONFIG.IS_DEMO_MODE ? 'dashboard' : 'referrals'));
      setSelectedOrgId(route.orgId || null);
      setSelectedPersonId(route.personId || null);
      setSelectedTab(route.tab);
      if (route.ecosystemId) {
        setCurrentEcosystemId(route.ecosystemId);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    writeRouteToLocation({
      view,
      orgId: selectedOrgId || undefined,
      personId: selectedPersonId || undefined,
      tab: selectedTab,
      ecosystemId: currentEcosystemId,
      inviteToken: pendingInviteToken || undefined,
    }, 'replace');
  }, [view, selectedOrgId, selectedPersonId, selectedTab, currentEcosystemId, pendingInviteToken]);

  useEffect(() => {
    // Until the signed-in person has resolved, the role is unknown — don't
    // bounce a deep link (an invite landing on Joining, a bookmarked
    // Partners page) to Referrals on the way in.
    if (shouldRequireAuth && !activeUser) return;
    const viewFeatureBlocked =
      (view === 'dashboard' && !canAccessDashboard) ||
      (view === 'interactions' && !canAccessInteractions) ||
      (view === 'reports' && !canAccessReports) ||
      (view === 'integration' && !canAccessIntegrationGuide) ||
      (view === 'partners' && !canAccessPartners) ||
      (view === 'api_console' && !canAccessApiConsole) ||
      (view === 'data_quality' && !canAccessDataQuality) ||
      (view === 'data_standards' && !canAccessDataStandards) ||
      (view === 'inbound_intake' && !canAccessInboundIntake) ||
      (view === 'platform_admin' && !canAccessPlatformAdmin);

    if (viewFeatureBlocked) {
      setView(currentRole === 'entrepreneur' ? 'my_ventures' : 'referrals');
    }
  }, [
    canAccessApiConsole,
    canAccessDashboard,
    canAccessDataQuality,
    canAccessDataStandards,
    canAccessInboundIntake,
    canAccessIntegrationGuide,
    canAccessInteractions,
    canAccessPartners,
    canAccessPlatformAdmin,
    canAccessReports,
    currentRole,
    view,
    shouldRequireAuth,
    activeUser,
  ]);

  const deferDirectoryRefresh = useJoiningNavigation(
    view,
    orgSignature === 'unsigned' && (currentRole === 'eso_admin' || (isPlatformAdmin && !!myOrganization?.roles.includes('eso'))),
    () => { setSelectedOrgId(null); setView('join_network'); },
    refreshData,
  );

  const shouldShowAuthLoading = shouldRequireAuth && (
    session.status === 'loading' ||
    (!!session.authUser && isResolvingAuthPerson) ||
    (!!session.authUser && !hasAttemptedPersonResolution)
  );
  const normalizedInviteEmail = pendingInviteSummary?.email?.trim().toLowerCase() || '';
  const normalizedAuthEmail = session.authUser?.email?.trim().toLowerCase() || '';
  const inviteRequiresDifferentAccount = !!pendingInviteToken
    && !!normalizedInviteEmail
    && !!normalizedAuthEmail
    && normalizedInviteEmail !== normalizedAuthEmail;

  if (shouldShowAuthLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-6 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 px-8 py-10 shadow-2xl shadow-black/30 backdrop-blur">
          <div className="text-lg font-semibold">Loading Entrepreneurship Nexus</div>
          <div className="mt-2 text-sm text-slate-300">Restoring your session and workspace.</div>
          <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-indigo-400" />
          </div>
        </div>
      </div>
    );
  }

  if (shouldRequireAuth && session.status !== 'authenticated') {
    return (
      <AuthGateView
        status={session.authUser ? 'needs_profile' : 'unauthenticated'}
        authUserEmail={session.authUser?.email}
        authUid={session.authUser?.uid}
        organizations={ALL_ORGANIZATIONS}
      />
    );
  }

  if (inviteRequiresDifferentAccount) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-6 text-slate-100">
        <div className="w-full max-w-2xl rounded-3xl border border-white/10 bg-white/5 px-8 py-10 shadow-2xl shadow-black/30 backdrop-blur">
          <div className="inline-flex rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
            Invite Link Detected
          </div>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-white">This invite is for a different account</h1>
          <p className="mt-3 text-sm leading-7 text-slate-300">
            You are currently signed in as <strong className="text-white">{session.authUser?.email}</strong>, but this invitation is for <strong className="text-white">{pendingInviteSummary?.email}</strong>.
          </p>
          <p className="mt-3 text-sm leading-7 text-slate-300">
            Sign out, then continue with the invited email address to accept the invite.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              className="rounded bg-white px-4 py-2 font-medium text-slate-900 hover:bg-slate-100"
              onClick={() => { void signOutUser(); }}
            >
              Sign out and continue
            </button>
            <button
              className="rounded border border-white/15 px-4 py-2 font-medium text-slate-200 hover:bg-white/5"
              onClick={() => { window.location.href = '/'; }}
            >
              Stay in current workspace
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!activeUser || !viewerContext) {
    return null;
  }

  return (
    <AppDataProvider repos={repos} viewer={viewerContext} ecosystems={availableEcosystemList}>
      <AppShell
        user={activeUser}
        actingOrganizationName={myOrganization?.name || null}
        actingOrganizationId={myOrganization?.id || null}
        actingOrganizations={actingOrganizations}
        currentRole={currentRole}
        currentEcosystem={currentEcosystem}
        availableEcosystems={currentRole === 'platform_admin' ? availableEcosystemList : availableEcosystemList.filter(e => activeUser.memberships?.some(m => m.ecosystem_id === e.id))}
        onSwitchEcosystem={(ecosystemId) => applyRoute({
          view,
          orgId: selectedOrgId,
          personId: selectedPersonId,
          tab: selectedTab,
          ecosystemId,
        }, 'push')}
        onSwitchActingOrganization={switchActingOrg}
        onSelectOrganization={navigateToOrg}
        view={view}
        onNavigate={handleNavigate}
        onOpenProfile={() => applyRoute({ view: 'person_detail', personId: activeUser.id, ecosystemId: currentEcosystemId }, 'push')}
        onSwitchUser={() => setIsSwitchUserOpen(true)}
        onStartDemo={() => setShowDemo(true)}
        feedbackContext={{
          personId: activeUser.id,
          personName: `${activeUser.first_name} ${activeUser.last_name}`,
          role: currentRole,
          orgId: currentOrgId,
          orgName: myOrganization?.name,
          ecosystemId: currentEcosystemId,
          currentView: view,
        }}
      >
           {!CONFIG.IS_DEMO_MODE && (
             <div className="mb-3">
               <LinkedAccountBanner
                 ecosystemId={currentEcosystemId}
                 personRefs={activeUser.external_refs || []}
               />
             </div>
           )}
           {orgSignature === 'unsigned' && view !== 'join_network' && (isEsoRole || !!myOrganization?.roles.includes('eso')) && (
             <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#8b1919]/30 bg-[#8b1919]/5 px-4 py-3 text-sm text-gray-800">
               <span>
                 <strong>{myOrganization?.name || 'Your organization'}</strong> has not signed the network agreements for {currentEcosystem.name} yet.
                 Until it does, you see only your own organization's records and cannot connect your system.
               </span>
               <button
                 type="button"
                 onClick={() => handleNavigate('join_network')}
                 className="rounded bg-[#8b1919] px-3 py-1.5 font-semibold text-white hover:bg-[#710a0a]"
               >
                 {currentRole === 'eso_admin' || isPlatformAdmin ? 'Review and sign' : 'Read the agreements'}
               </button>
             </div>
           )}
           {view === 'partners' && canAccessPartners && (
               <PartnersView
                 organizations={organizations}
                 ecosystem={currentEcosystem}
                 viewerRole={currentRole}
                 onSelectOrganization={(orgId) => navigateToOrg(orgId)}
                 onRefresh={refreshData}
               />
           )}
           {view === 'join_network' && (
               <JoinNetworkView
                 organizations={organizations}
                 actingId={currentOrgId}
                 requestedId={selectedOrgId}
                 loading={loadingOrganizations}
                 onOpenWorkspace={handleNavigate}
                 onChoose={orgId => applyRoute({ view: 'join_network', orgId, ecosystemId: currentEcosystemId })}
                 onRetry={() => { repos.networkView.invalidate(); refreshData(); }}
                 ecosystem={currentEcosystem}
                 person={activeUser}
                 role={currentRole}
                 onSigned={() => {
                   repos.networkView.invalidate();
                   deferDirectoryRefresh();
                   setSignatureVersion(v => v + 1);
                 }}
                 onOpenIntegrationGuide={orgId => {
                   if (isPlatformAdmin && orgId !== currentOrgId) switchActingOrg(orgId);
                   handleNavigate('integration');
                 }}
               />
           )}
           {view === 'dashboard' && (
               canAccessDashboard ? (
               <DashboardView ecosystem={currentEcosystem} onOpenReferrals={() => handleNavigate('referrals')} />
               ) : null
           )}
           {view === 'directory' && (
              <DirectoryView
                organizations={organizations}
                interactions={interactions}
                onSelect={navigateToOrg}
                onAdd={() => setIsAddOrgOpen(true)}
                onRefresh={() => setDataVersion(v => v + 1)}
              />
           )}
           {view === 'contacts' && (
               <ContactsView 
                   people={people} 
                   organizations={organizations} 
                   interactions={interactions}
                   onSelectPerson={navigateToPerson} 
               />
           )}
           {view === 'interactions' && (
               canAccessInteractions ? (
               <InteractionsView />
               ) : null
           )}
           {view === 'coaching' && (
             !CONFIG.IS_DEMO_MODE && (isEsoRole || isPlatformAdmin) && currentOrgId ?
             <CoachingView key={JSON.stringify([activeUser.id,currentOrgId,currentEcosystemId,currentRole])}
               people={people} organizations={organizations} referrals={referrals} refresh={refreshData}
               openReferrals={()=>handleNavigate('referrals')} /> :
             <p>Choose a member organization with an active coaching account to open this workspace.</p>
           )}
           {view === 'referrals' && (
                <ReferralsView
                  currentUser={activeUser}
                  allReferrals={referrals}
                  organizations={organizations}
                  people={people}
                  onSelectOrganization={navigateToOrg}
                  onSelectPerson={navigateToPerson}
                  onEditMyTemplates={() => applyRoute({ view: 'person_detail', personId: activeUser.id, tab: 'settings', ecosystemId: currentEcosystemId }, 'push')}
                  onRefresh={refreshData}
                />
           )}
           {view === 'referral_form' && (
                <ReferralFormView
                  currentUser={activeUser}
                  organizations={organizations}
                  onReferralCreated={() => {}}
                />
           )}
           {view === 'reports' && (
               canAccessReports ? (
                <ReportsView />
               ) : null
           )}
           {view === 'data_quality' && (
               canAccessDataQuality ? (
               <DataQualityView organizations={organizations} archivedOrganizations={archivedOrganizations} onRefresh={refreshData} />
               ) : null
           )}
           {view === 'data_standards' && (
               canAccessDataStandards ? (
               <DataStandardsView />
               ) : null
           )}
           {view === 'integration' && canAccessIntegrationGuide && (
               loadingOrganizations ? <p role="status">Loading integration guide…</p> :
               <IntegrationGuideView
                 organization={myOrganization}
                 ecosystem={currentEcosystem}
                 viewerRole={currentRole}
                 orgSignature={orgSignature}
                 onOpenApiConsole={() => handleNavigate('api_console')}
                 onOpenJoinNetwork={() => handleNavigate('join_network')}
               />
           )}
           {view === 'api_console' && (
               canAccessApiConsole ? (
               <APIConsoleView />
               ) : null
           )}
           {view === 'ecosystem_config' && (
               <EcosystemConfigView
                 ecosystem={currentEcosystem}
                 allEcosystems={availableEcosystemList.map(e => {
                   const ov = ecosystemOverrides[e.id];
                   if (!ov) return e;
                   return { ...e, ...ov, settings: { ...e.settings, ...(ov.settings || {}) } };
                 })}
                 viewerRole={currentRole}
               />
           )}
           {view === 'inbound_intake' && (
               canAccessInboundIntake ? (
               <InboundIntakeView />
               ) : null
           )}
           {view === 'platform_admin' && canAccessPlatformAdmin && (
               <PlatformAdminView onNavigate={handleNavigate} />
           )}
           {view === 'admin_access_log' && canAccessPlatformAdmin && (
               <AdminAccessLogView />
           )}
           {view === 'my_ventures' && (
               <MyVenturesView 
                  person={activeUser} 
                  organizations={organizations} 
                  people={people}
                  interactions={interactions}
                  referrals={referrals}
                  services={services}
                  actingOrgId={currentOrgId}
                  onRefresh={refreshData}
                  onChooseNetworks={networkOffer && networkOffer.networks.length > 1 ? () => setIsChoosingNetworks(true) : undefined}
                  onSelectOrganization={navigateToOrg}
                  onCreateOrganization={() => setIsAddOrgOpen(true)}
                  currentEcosystem={currentEcosystem}
                />
           )}
           {view === 'user_management' && (
               <UserManagementView 
                  people={people} 
                  organizations={organizations} 
                  onRefresh={refreshData} 
                  onSelectPerson={navigateToPerson}
                  onSelectOrganization={(orgId) => navigateToOrg(orgId)}
               />
           )}
           
           {/* Detailed Views */}
           {view === 'detail' && selectedOrganization && (
              <OrganizationDetailView
                org={selectedOrganization}
                organizations={organizations}
                people={people}
                interactions={interactions}
                referrals={referrals}
                services={services}
                currentEcosystem={currentEcosystem}
                onBack={() => applyRoute({ view: 'directory', ecosystemId: currentEcosystemId }, 'push')}
                onRefresh={refreshData}
                initialTab={selectedTab}
                onTabChange={(tab) => applyRoute({ view: 'detail', orgId: selectedOrgId, tab, ecosystemId: currentEcosystemId }, 'push')}
                onSelectPerson={navigateToPerson}
                onSelectOrganization={navigateToOrg}
                onNavigateToReferrals={() => applyRoute({ view: 'referrals', ecosystemId: currentEcosystemId }, 'push')}
              />
           )}
           {view === 'person_detail' && selectedPerson && (
              <PersonDetailView 
                 person={selectedPerson}
                 organizations={organizations}
                 interactions={interactions}
                 referrals={referrals}
                 services={services}
                 onBack={() => applyRoute({ view: 'contacts', ecosystemId: currentEcosystemId }, 'push')}
                 initialTab={(selectedTab as 'associations' | 'interactions' | 'referrals' | 'participation' | undefined) || 'associations'}
                 onTabChange={(tab) => applyRoute({ view: 'person_detail', personId: selectedPersonId, tab, ecosystemId: currentEcosystemId }, 'push')}
                 onSelectOrganization={(orgId) => navigateToOrg(orgId)}
                 onRefresh={refreshData}
                 onLogInteraction={() => {}}
                 onCreateReferral={() => {}}
              />
           )}
           {view === 'person_detail' && selectedPersonId && !selectedPerson && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-6 py-5 text-sm text-amber-900">
                That person is not available in the current ecosystem view or no longer exists.
              </div>
           )}

           {/* Entrepreneur Specific Routes */}
           {view === 'my_org' && myOrganization && (
              <OrganizationDetailView 
                org={myOrganization} 
                organizations={organizations}
                people={people}
                interactions={interactions}
                referrals={referrals}
                services={services}
                currentEcosystem={currentEcosystem}
                onBack={() => applyRoute({ view: 'my_ventures', ecosystemId: currentEcosystemId }, 'push')}
                onRefresh={refreshData}
                initialTab={selectedTab}
                onTabChange={(tab) => applyRoute({ view: 'my_org', tab, ecosystemId: currentEcosystemId }, 'push')}
                onSelectPerson={navigateToPerson}
                onSelectOrganization={navigateToOrg}
              />
           )}
           {view === 'my_org' && !myOrganization && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-6 py-5 text-sm text-amber-900">
                Your account does not currently have a primary organization linked in this ecosystem yet.
              </div>
           )}
           
           {/* Fallback for other views */}
           {!APP_VIEWS.has(view) && (
              <div className="flex items-center justify-center h-full text-gray-400">
                View "{view}" is under construction.
              </div>
           )}
      </AppShell>

      {isChoosingNetworks && networkOffer && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-50">
          <NetworkChoiceGate
            networks={networkOffer.networks}
            // Memberships, data and access all change, so start clean.
            onSaved={() => window.location.assign('/')}
            onCancel={networkOffer.ask ? undefined : () => setIsChoosingNetworks(false)}
          />
        </div>
      )}

      {/* Onboarding Data-Sharing Acknowledgment. onAccepted re-checks the
          required list so users with multiple missing agreements (e.g. an
          entrepreneur who needs both privacy_policy and federation_compact)
          see them serially without a page refresh. */}
      {pendingAgreementType && activeUser && session.authUser && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <AgreementGate
            agreementType={pendingAgreementType}
            authUid={session.authUser.uid}
            personId={activeUser.id}
            ecosystemId={currentEcosystemId}
            ecosystemName={currentEcosystem?.name}
            onAccepted={async () => {
              if (!activeUser || !session.authUser?.uid) {
                setPendingAgreementType(null);
                return;
              }
              try {
                const { REQUIRED_AGREEMENTS } = await import('../domain/agreements/types');
                const { FirebaseAgreementsRepo } = await import('../data/repos/firebase/agreements');
                const required = REQUIRED_AGREEMENTS[activeUser.system_role] || [];
                if (required.length === 0) {
                  setPendingAgreementType(null);
                  return;
                }
                const repo = new FirebaseAgreementsRepo();
                const accepted = await repo.getAcceptedTypes(session.authUser.uid, currentEcosystemId);
                const nextMissing = required.find((t) => !accepted.has(t));
                setPendingAgreementType(nextMissing || null);
              } catch {
                // If the re-check fails, fall through to closing the gate
                // rather than blocking the user forever.
                setPendingAgreementType(null);
              }
            }}
          />
        </div>
      )}

      {/* Demo Tour Component */}
      {CONFIG.IS_DEMO_MODE && (
        <DemoWalkthrough 
          isOpen={showDemo} 
          onClose={() => setShowDemo(false)} 
          onNavigate={(targetView, targetId, targetTab) => {
              setView(targetView);
              setSelectedTab(targetTab);
              if (targetView === 'detail' && targetId) {
                  setSelectedOrgId(targetId);
              }
          }}
          onSwitchUser={(role) => {
             // demoPersonas, not MOCK_PEOPLE: a tour must never seat the
             // visitor as a persona this build deliberately withholds
             // (the compact profile has no coach/mentor seat).
             const newUser = demoPersonas.find(p => p.system_role === role);
             if (newUser) {
                 setDemoUser(newUser);
                 if (newUser.memberships?.length > 0) {
                     setCurrentEcosystemId(newUser.memberships[0].ecosystem_id);
                 }
             }
          }}
        />
      )}

      {/* Modals */}
      <Modal isOpen={isAddOrgOpen} onClose={() => { setIsAddOrgOpen(false); setAddOrgError(null); }} title="Add New Organization">
          <AddOrgForm
            saveError={addOrgError}
            onSave={async (org, esoDomains) => {
                setAddOrgError(null);
                try {
                const canSetFunctionalRoles = isPlatformAdmin || currentRole === 'ecosystem_manager';
                const newOrg = { ...org, ecosystem_ids: [currentEcosystemId], roles: canSetFunctionalRoles ? org.roles : [] };
                await repos.organizations.add(newOrg);

                if (newOrg.roles.includes('eso') && esoDomains.length > 0) {
                    const now = new Date().toISOString();
                    await Promise.all(esoDomains.flatMap(domain => [
                        setDocument('authorized_sender_domains', `asd_${newOrg.id}_${domain.replace(/\./g, '_')}`, {
                            id: `asd_${newOrg.id}_${domain.replace(/\./g, '_')}`,
                            ecosystem_id: currentEcosystemId,
                            organization_id: newOrg.id,
                            domain,
                            is_active: true,
                            access_policy: 'approved',
                            allow_sender_affiliation: true,
                            allow_auto_acknowledgement: true,
                            allow_invite_prompt: true,
                            created_at: now,
                        }),
                        setDocument('organization_aliases', `alias_${domain.replace(/\./g, '_')}`, {
                            id: `alias_${domain.replace(/\./g, '_')}`,
                            organization_id: newOrg.id,
                            domain,
                            created_at: now,
                        }),
                    ]));
                }

                if (activeUser && currentRole === 'entrepreneur') {
                    const existingAffiliations = getActiveOrganizationAffiliations(activeUser, currentEcosystemId);
                    const alreadyLinked = existingAffiliations.some((affiliation) => affiliation.organization_id === newOrg.id);
                    if (!alreadyLinked) {
                        await repos.people.update(activeUser.id, {
                            organization_id: activeUser.organization_id || newOrg.id,
                            organization_affiliations: [
                                ...(activeUser.organization_affiliations || []),
                                {
                                    organization_id: newOrg.id,
                                    role_title: 'Founder',
                                    relationship_type: 'founder',
                                    status: 'active',
                                    can_self_manage: true,
                                    ecosystem_ids: [currentEcosystemId],
                                    joined_at: new Date().toISOString(),
                                }
                            ]
                        });
                    }
                    switchActingOrg(newOrg.id);
                    applyRoute({ view: 'my_ventures', ecosystemId: currentEcosystemId }, 'push');
                } else {
                    setView('directory');
                }

                refreshData();
                setIsAddOrgOpen(false);
                setAddOrgError(null);
                } catch (err: any) {
                    setAddOrgError(err?.message || 'Failed to save organization. Check your permissions.');
                }
            }}
            onCancel={() => { setIsAddOrgOpen(false); setAddOrgError(null); }}
          />
      </Modal>

      {CONFIG.IS_DEMO_MODE && (
        <Modal isOpen={isSwitchUserOpen} onClose={() => setIsSwitchUserOpen(false)} title="Switch Context (User)">
            <div className="space-y-2">
                <p className="text-sm text-gray-500 mb-4">Select a user to simulate their permissions and view.</p>
                {demoPersonas.map(p => (
                    <button 
                      key={p.id} 
                      onClick={() => { 
                          setDemoUser(p); 
                          if (p.memberships?.length > 0) {
                              setCurrentEcosystemId(p.memberships[0].ecosystem_id);
                          }
                          setIsSwitchUserOpen(false); 
                      }}
                      className="w-full text-left p-3 hover:bg-gray-100 rounded border border-gray-200 flex items-center justify-between group"
                    >
                        <div>
                            <div className="font-medium text-gray-900">{p.first_name} {p.last_name}</div>
                            <div className="text-xs text-gray-500">{p.system_role}</div>
                        </div>
                        {demoUser.id === p.id && <span className="text-indigo-600 font-bold">Active</span>}
                    </button>
                ))}
            </div>
        </Modal>
      )}
    </AppDataProvider>
  );
};

export default App;
