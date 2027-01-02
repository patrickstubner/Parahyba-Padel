import { groupDisplayName } from './lib/groupDisplayName.ts';
import { GroupNameCopyContext } from './ui/GroupBadge.tsx';
import { validateGroupGenderMembers } from './engine/gender.ts';
import { isFixedTeamDraft, draftGroupMembersWithGender } from './state/draftOps.ts';
import { useEffect, useMemo, useState } from 'react';
import './App.css';
import { COPY, detectBrowserLocale, type Locale } from './i18n.ts';
import { parseAppRoute, spectatorUrl, tvUrl } from './lib/appRoute.ts';
import { rememberTestKey, takeTestKeyForSlug, withTestKeyFragment } from './lib/privateTestKey.ts';
import { isPublicReadOnlyRoute, publicRouteSlug } from './lib/publicRoute.ts';
import { localTournamentMatchesSlug } from './lib/publicTournament.ts';
import { buildScheduleDaysFromDraft, hasInvalidScheduleDays } from './lib/scheduleDays.ts';
import { todayIso } from './state/ids.ts';
import { getMenuCurrentTournament, type MenuTournament } from './state/menuCurrent.ts';
import {
  emptyDraft,
  loadTemplates,
  persistTemplates,
  snapshotTemplate,
  templateDisplayName,
  type SetupDraft,
  type TournamentTemplate,
} from './state/templates.ts';
import { activeGroups, assignDefaultGroups, draftHasInvalidLivestream, livestreamsFromDraft, startTournamentFromDraft } from './state/draftOps.ts';
import { loadSession, saveSession, type AppSession, type AppView, type StoredTournament } from './state/storage.ts';
import { setStorageWritesEnabled } from './state/storageGate.ts';
import { useOfflineSync } from './state/useOfflineSync.ts';
import { useTournamentRefresh } from './state/useTournamentRefresh.ts';
import type { ScoreDraft } from './state/scoreDraft.ts';
import { Header } from './ui/Header.tsx';
import { AppMenu, type AppPage } from './ui/AppMenu.tsx';
import { InstallGuidePage } from './ui/InstallGuidePage.tsx';
import { isIosDevice, promptPwaInstall, usePwaInstall } from './lib/usePwaInstall.ts';
import { SetupScreen } from './ui/SetupScreen.tsx';
import { LiveScreen } from './ui/LiveScreen.tsx';
import { PreStartPreview } from './ui/PreStartPreview.tsx';
import { TvScreen } from './ui/TvScreen.tsx';
import { SystemStatusPage } from './ui/SystemStatusPage.tsx';
import { PhotoGallery } from './ui/PhotoGallery.tsx';
import { PhotoManagePage } from './ui/PhotoManagePage.tsx';
import { SponsorBar } from './ui/SponsorBar.tsx';
import { SponsorManagePage } from './ui/SponsorManagePage.tsx';
import { SetupSponsorsPanel } from './ui/SetupSponsorsPanel.tsx';
import { VersionHistoryPage } from './ui/VersionHistoryPage.tsx';
import { OnlineStatus } from './ui/OnlineStatus.tsx';
import { InviteActivation } from './ui/InviteActivation.tsx';
import { CoOrganizerSection, InvitePanel } from './ui/InvitePanel.tsx';
import { useOrganizerInvites } from './state/useOrganizerInvites.ts';
import { useSponsors } from './state/useSponsors.ts';
import { invitePath } from './lib/inviteToken.ts';
import { fetchAdminSession, fetchOrganizerIdentity, loginAdmin, logoutAdmin, type LoginRole } from './lib/adminApi.ts';
import type { LoginResult } from './ui/AdminLogin.tsx';
import { createRemoteTournament, deleteRemoteTournament, fetchRemoteTournaments } from './lib/tournamentApi.ts';
import {
  deleteLocalTournament,
  loadLocalTournaments,
  mergeOverviewLists,
  saveLocalTournament,
  toOverviewTournament,
  type OverviewTournament,
} from './state/tournamentCatalog.ts';
import { TournamentOverview } from './ui/TournamentOverview.tsx';
import { AdminLogin } from './ui/AdminLogin.tsx';
import { UserManagement } from './ui/UserManagement.tsx';
import { PasswordResetView } from './ui/PasswordResetView.tsx';
import { isResetHash, takeResetTokenFromLocation } from './lib/resetToken.ts';

function fallbackSession(): AppSession {
  return {
    version: 1,
    // Saved language is applied by loadSession; otherwise use the browser language, or English.
    locale: detectBrowserLocale(),
    view: 'setup',
    draft: emptyDraft(todayIso()),
    tournament: null,
    pendingScores: {},
  };
}

function menuStatus(tournament: StoredTournament): MenuTournament['status'] {
  if (tournament.phase === 'finished' || tournament.engine.status === 'completed' || tournament.completedAt) {
    return 'done';
  }
  if (tournament.phase === 'live') {
    return 'running';
  }
  return 'open';
}

function targetLabel(copy: (typeof COPY)['pt-BR'], draft: SetupDraft, tournament: StoredTournament | null): string {
  const unit = (tournament?.engine.config.scoreUnit ?? draft.scoreUnit) === 'points' ? copy.points : copy.gamesUnit;
  const mode = tournament?.engine.config.scoreMode ?? draft.scoreMode;
  const value = tournament?.engine.config.targetValue ?? draft.targetValue;
  const courts = tournament?.engine.courts.length ?? draft.courts.length;
  const format = (tournament?.engine.config.format ?? draft.format) === 'americano' ? 'Americano' : 'Mexicano';
  const score = (mode === 'total' ? copy.totalPrefix : copy.untilPrefix) + value + ' ' + unit + (mode === 'target' ? copy.toWin : '');
  return `${format} · ${score} · ${courts} ${courts === 1 ? copy.courtWord.toLowerCase() : copy.courtsWord.toLowerCase()}`;
}

function readOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function draftBelongsToTournament(draft: SetupDraft, tournament: StoredTournament | null): boolean {
  if (!tournament) {
    return false;
  }
  const draftTitle = draft.title.trim() || 'Parahyba Open';
  const tournamentTitle = tournament.title.trim() || 'Parahyba Open';
  return (
    draftTitle === tournamentTitle &&
    (draft.eventDate || '') === (tournament.eventDate || '') &&
    (draft.startTime || '') === (tournament.startTime || '') &&
    (draft.endTime || '') === (tournament.endTime || '')
  );
}

export function App() {
  const fallback = useMemo(() => fallbackSession(), []);
  const [session, setSession] = useState<AppSession>(() => loadSession(fallback));
  const [draftTournamentId, setDraftTournamentId] = useState<string | null>(() =>
    draftBelongsToTournament(session.draft, session.tournament) ? (session.tournament?.id ?? null) : null,
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [online, setOnline] = useState(readOnline);
  const [templates, setTemplates] = useState<TournamentTemplate[]>(() => loadTemplates());
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [startBlock, setStartBlock] = useState('');
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSel, setMergeSel] = useState<string[]>([]);
  const [mergeName, setMergeName] = useState('');
  const [pendingStart, setPendingStart] = useState<SetupDraft | null>(null);
  const [route, setRoute] = useState(() => parseAppRoute(typeof window === 'undefined' ? '/' : window.location.pathname));
  const [viewerFilter, setViewerFilter] = useState('');
  const [remoteTournament, setRemoteTournament] = useState<StoredTournament | null>(null);
  const [appPage, setAppPage] = useState<AppPage | null>(null);
  const pwaInstall = usePwaInstall();
  // Once the app is installed, the install guide page is no longer needed and closes itself.
  if (pwaInstall.installed && appPage === 'install') {
    setAppPage(null);
  }
  // Photo management opened from the system status page returns there; opened from the menu it returns to the main view.
  const [photosFromSystem, setPhotosFromSystem] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [loginSignedIn, setLoginSignedIn] = useState(false);
  const [loginRole, setLoginRole] = useState<LoginRole | null>(null);
  const [loginUser, setLoginUser] = useState<string | null>(null);
  const [organizerUser, setOrganizerUser] = useState<string | null>(null);
  const [organizerIdentityRole, setOrganizerIdentityRole] = useState<'owner' | 'co_organizer' | null>(null);
  const [adminApiAvailable, setAdminApiAvailable] = useState(false);
  // Spectator views skip the session check on load, so the sign-in page only reports "unavailable" once it was checked.
  const [spectatorSignInChecked, setSpectatorSignInChecked] = useState(false);
  const [resetRoute, setResetRoute] = useState(() => takeResetTokenFromLocation());

  useEffect(() => {
    // A reset link pasted into an already open tab only changes the fragment (hashchange),
    // so pick it up without requiring a reload. takeResetTokenFromLocation strips the fragment.
    const onHashChange = () => {
      if (isResetHash(window.location.hash)) {
        setResetRoute(takeResetTokenFromLocation());
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const [loginPrefillEmail, setLoginPrefillEmail] = useState('');
  const [loginEmail, setLoginEmail] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(() => parseAppRoute(typeof window === 'undefined' ? '/' : window.location.pathname).kind === 'admin');
  const [testMode, setTestMode] = useState(false);
  const [privateTestChoice, setPrivateTestChoice] = useState(false);
  const canCreatePrivateTest = loginSignedIn && Boolean(loginEmail);
  const [catalog, setCatalog] = useState<StoredTournament[]>([]);
  const [remoteOverview, setRemoteOverview] = useState<OverviewTournament[]>([]);
  const copy = COPY[session.locale];
  const publicReadOnly = isPublicReadOnlyRoute(route);
  const spectator = route.kind === 'spectator' || route.kind === 'spectator-missing';
  const publicTv = route.kind === 'tv' || route.kind === 'tv-missing';
  const inviteRoute = route.kind === 'invite' || route.kind === 'invite-missing';
  const adminRoute = route.kind === 'admin' || adminOpen;
  const publicSlug = publicRouteSlug(route);
  const [spectatorTestKey, setSpectatorTestKey] = useState<string | null>(() =>
    takeTestKeyForSlug(publicRouteSlug(parseAppRoute(typeof window === 'undefined' ? '/' : window.location.pathname))),
  );
  useEffect(() => {
    if (!publicReadOnly) {
      return;
    }
    const syncKey = () => {
      const slug = publicRouteSlug(parseAppRoute(window.location.pathname));
      const key = takeTestKeyForSlug(slug);
      if (key) {
        setSpectatorTestKey(key);
      }
    };
    syncKey();
    window.addEventListener('hashchange', syncKey);
    window.addEventListener('popstate', syncKey);
    return () => {
      window.removeEventListener('hashchange', syncKey);
      window.removeEventListener('popstate', syncKey);
    };
  }, [publicReadOnly, route]);
  const localSlugMatch = Boolean(publicSlug) && localTournamentMatchesSlug(session.tournament, publicSlug ?? '');
  // A local copy of a private test tournament is only shown on its public link to its creator or with the share key.
  const localPrivate = session.tournament?.isPrivateTest === true;
  const localPrivateAllowed =
    !localPrivate ||
    (Boolean(spectatorTestKey) && spectatorTestKey === session.tournament?.privateViewKey) ||
    (Boolean(loginEmail) && loginEmail?.toLowerCase() === session.tournament?.createdByEmail);
  const localMatch = localSlugMatch && localPrivateAllowed;
  const remoteSlug = route.kind === 'spectator-missing' || route.kind === 'tv-missing' ? null : (publicSlug ?? session.tournament?.slug ?? null);
  const remoteMatch = Boolean(remoteTournament && remoteSlug && remoteTournament.slug === remoteSlug);
  const tvOpen = publicTv || session.view === 'tv';
  const activeTournament = (publicReadOnly || tvOpen) && remoteMatch
    ? remoteTournament
    : publicReadOnly
      ? localMatch
        ? session.tournament
        : null
      : session.tournament;
  setStorageWritesEnabled(!publicReadOnly && !inviteRoute);
  const canPublishRemote = Boolean(isSuperAdmin || loginSignedIn || organizerUser || organizerIdentityRole);
  const offlineSync = useOfflineSync({
    enabled: !publicReadOnly && !inviteRoute,
    session,
    online,
    fallback,
    onHydrate: (next) => {
      setSession(next);
      setDraftTournamentId(draftBelongsToTournament(next.draft, next.tournament) ? (next.tournament?.id ?? null) : null);
    },
    canPublishRemote,
    onPrivateViewKey: (slug, key) => {
      rememberTestKey(slug, key);
      setSession((currentSession) =>
        currentSession.tournament?.slug === slug && !currentSession.tournament.privateViewKey
          ? { ...currentSession, tournament: { ...currentSession.tournament, privateViewKey: key } }
          : currentSession,
      );
    },
  });

  useEffect(() => {
    setStorageWritesEnabled(!publicReadOnly && !inviteRoute);
    if (!publicReadOnly && !inviteRoute) {
      saveSession(session);
    }
    document.documentElement.lang = session.locale;
  }, [session, publicReadOnly, inviteRoute]);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const syncRoute = () => {
      setRemoteTournament(null);
      const next = parseAppRoute(window.location.pathname);
      setRoute(next);
      // Browser Back/Forward away from /admin closes the dedicated sign-in page.
      if (next.kind !== 'admin') {
        setAdminOpen(false);
        setAppPage((page) => (page === 'admin' ? null : page));
      }
    };
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    if (publicReadOnly || inviteRoute) {
      return;
    }
    void fetchAdminSession().then((state) => {
      setAdminApiAvailable(state.available);
      setIsSuperAdmin(state.isSuperAdmin);
      setLoginSignedIn(state.signedIn);
      setLoginRole(state.signedIn ? state.role : null);
      setLoginUser(state.signedIn ? (state.displayName ?? state.email) : null);
      setLoginEmail(state.signedIn ? state.email : null);
    });
    void fetchOrganizerIdentity().then((identity) => {
      setOrganizerUser(identity.signedIn ? identity.displayName : null);
      setOrganizerIdentityRole(identity.signedIn ? identity.role : null);
    });
  }, [publicReadOnly, inviteRoute]);

  useEffect(() => {
    if (publicReadOnly || inviteRoute) {
      return;
    }
    void loadLocalTournaments().then((rows) => setCatalog(rows));
  }, [publicReadOnly, inviteRoute, session.tournament]);

  useEffect(() => {
    if (publicReadOnly || inviteRoute || !session.tournament) {
      return;
    }
    void saveLocalTournament(session.tournament);
  }, [publicReadOnly, inviteRoute, session.tournament]);

  useEffect(() => {
    if (publicReadOnly || inviteRoute || !online) {
      return;
    }
    void fetchRemoteTournaments().then((rows) => {
      if (rows) {
        setRemoteOverview(rows);
      }
    });
  }, [publicReadOnly, inviteRoute, online, isSuperAdmin, loginSignedIn, session.view]);

  const refresh = useTournamentRefresh({
    enabled: Boolean(publicSlug) || (tvOpen && Boolean(activeTournament?.slug)),
    slug: publicSlug ?? activeTournament?.slug ?? null,
    localTournament: activeTournament,
    fallbackSession: fallback,
    publicReadOnly,
    testKey:
      spectatorTestKey ??
      (activeTournament?.isPrivateTest && activeTournament.privateViewKey ? activeTournament.privateViewKey : null),
    onRemoteTournament: (tournament) => setRemoteTournament(tournament),
    onLocalSession: (next) => {
      if (publicReadOnly) {
        if (localTournamentMatchesSlug(next.tournament, publicSlug ?? '')) {
          setSession((current) => ({ ...current, locale: next.locale, tournament: next.tournament, pendingScores: next.pendingScores }));
        }
        return;
      }
      setSession(next);
    },
  });

  const current = useMemo(() => {
    const tournaments: MenuTournament[] = [];
    const tournament = activeTournament;
    if (tournament) {
      tournaments.push({
        id: tournament.id,
        title: tournament.title,
        date: tournament.eventDate,
        status: menuStatus(tournament),
        completedAt: tournament.completedAt ?? undefined,
        format: tournament.engine.config.format === 'mexicano' ? 'Mexicano' : 'Americano',
      });
    } else if (!publicReadOnly && session.draft.players.length > 0) {
      tournaments.push({
        id: 'draft',
        title: session.draft.title,
        date: session.draft.eventDate,
        status: 'open',
        format: session.draft.format === 'mexicano' ? 'Mexicano' : 'Americano',
      });
    }
    return getMenuCurrentTournament(tournaments, new Date());
  }, [activeTournament, publicReadOnly, session.draft]);

  function update(patch: Partial<AppSession>) {
    setSession((currentSession) => ({ ...currentSession, ...patch }));
  }

  function showToast(message: string) {
    setToast(message);
  }

  const invites = useOrganizerInvites({
    copy,
    slug: session.tournament?.slug ?? (route.kind === 'invite' ? route.slug : null),
    title: session.tournament?.title || session.draft.title || 'Parahyba Open',
    inviteRoute,
    enabled: !publicReadOnly && !inviteRoute,
    onToast: showToast,
  });

  const inviteSlug =
    session.tournament?.slug && session.tournament.slug !== 'torneio'
      ? session.tournament.slug
      : session.tournament?.id && session.tournament.id !== 'torneio'
        ? session.tournament.id
        : null;
  const invitePanel = (
      <InvitePanel
        copy={copy}
        title={session.tournament?.title || session.draft.title || 'Parahyba Open'}
        slug={inviteSlug}
        organizers={invites.organizers}
        secrets={invites.secrets}
        apiUnavailable={invites.apiUnavailable}
        inviteName={invites.inviteName}
        inviteNote={invites.inviteNote}
        inviteCardId={invites.inviteCardId}
        canManage={invites.canManage}
        onName={invites.setInviteName}
        onNote={invites.setInviteNote}
        onCreate={() => {
          void invites.handleCreate();
        }}
        onToggleCard={(id) => {
          void invites.handleToggleCard(id);
        }}
        onRevoke={(id) => {
          void invites.handleRevoke(id);
        }}
        onReplace={(id) => {
          void invites.handleReplace(id);
        }}
        onCopy={(link) => {
          const ok = () => showToast(copy.inviteCopied);
          const fail = () => showToast(copy.inviteCopyFail);
          if (navigator.clipboard?.writeText) {
            void navigator.clipboard.writeText(link).then(ok, fail);
            return;
          }
          fail();
        }}
      />
  );
  const coSlot = (
    <CoOrganizerSection copy={copy} count={invites.coCount}>
      {invitePanel}
    </CoOrganizerSection>
  );

  function openTv() {
    setAppPage(null);
    setPhotosFromSystem(false);
    leaveAdminRoute();
    update({ view: 'tv' });
    setMenuOpen(false);
  }

  function openCurrentTournament() {
    setAppPage(null);
    setPhotosFromSystem(false);
    leaveAdminRoute();
    update({ view: publicReadOnly || session.tournament || activeTournament ? 'live' : 'setup' });
    setMenuOpen(false);
  }

  function leaveAdminRoute() {
    setAdminOpen(false);
    if (typeof window !== 'undefined' && window.location.pathname === '/admin') {
      window.history.replaceState({}, '', '/');
      setRoute({ kind: 'app' });
    }
  }

  function openAppPage(page: AppPage) {
    if (publicReadOnly && page !== 'versions' && page !== 'install') {
      return;
    }
    if (page === 'users' && !isSuperAdmin) {
      return;
    }
    leaveAdminRoute();
    setPhotosFromSystem(false);
    setAppPage(page);
    setMenuOpen(false);
  }

  async function handleInstallApp() {
    setMenuOpen(false);
    if (pwaInstall.canPrompt) {
      const outcome = await promptPwaInstall();
      if (outcome !== 'unavailable') {
        // Accepted: the app is installed and the entry disappears. Dismissed: stay where the user was.
        return;
      }
    }
    openAppPage('install');
  }

  function closeAppPage() {
    setAppPage(null);
    setPhotosFromSystem(false);
    setMenuOpen(false);
  }

  // Spectators stay on the shared /t/:slug (or /tv/:slug) URL; the sign-in page is a dedicated menu page on top of it,
  // so "back" returns to the same shared tournament without leaving the link.
  function openSpectatorSignIn() {
    if (!publicReadOnly) {
      return;
    }
    setPhotosFromSystem(false);
    setAppPage('admin');
    setMenuOpen(false);
    void fetchAdminSession().then((state) => {
      setAdminApiAvailable(state.available);
      setSpectatorSignInChecked(true);
    });
  }

  async function submitSpectatorSignIn(email: string, password: string): Promise<LoginResult> {
    const result = await loginAdmin(email, password);
    if (result.ok) {
      setIsSuperAdmin(result.isSuperAdmin);
      setLoginSignedIn(true);
      setLoginRole(result.role ?? (result.isSuperAdmin ? 'admin' : 'organizer'));
      setLoginUser(result.displayName ?? result.email ?? email);
      setLoginEmail(result.email ?? email);
      setLoginPrefillEmail('');
      setAdminApiAvailable(true);
      setAppPage(null);
      setAdminOpen(false);
      update({ view: 'overview' });
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/');
        setRoute({ kind: 'app' });
      }
      return 'ok';
    }
    if (result.status === 429) return 'limited';
    if (result.status === 0 || result.status === 404 || result.status === 405) return 'unavailable';
    return 'failed';
  }

  function prepareFromDraft(draft = session.draft, skipSmall = false, replaceActive = false) {
    if (hasInvalidScheduleDays(draft.eventDate, draft.scheduleDays)) {
      setStartBlock(copy.multiDayInvalid);
      return;
    }
    if (draftHasInvalidLivestream(draft)) {
      setStartBlock(copy.livestreamInvalid);
      return;
    }
    const groups = activeGroups(draft);
    if (draft.players.length < 4) {
      setStartBlock(copy.startNeedFour + draft.players.length + '.');
      return;
    }
    if (!skipSmall && groups.length >= 2 && groups.some((group) => draft.players.filter((player) => player.groupId === group.id).length < 4)) {
      const small = groups.filter((group) => draft.players.filter((player) => player.groupId === group.id).length < 4);
      setMergeSel(small.length >= 2 && small.length < groups.length ? small.map((group) => group.id) : []);
      setMergeName('');
      setMergeOpen(true);
      setStartBlock('');
      return;
    }
    if (groups.length > 0 && assignDefaultGroups(draft).players.some((player) => player.groupId === null)) {
      setStartBlock(copy.groupGenderUnassignedTitle + ': ' + copy.groupGenderUnassignedHint);
      return;
    }
    const fixedTeams = isFixedTeamDraft(draft);
    for (const group of groups) {
      const members =
        group.genderCategory === 'mixed'
          ? draftGroupMembersWithGender(draft, group.id)
          : draft.players.filter((player) => player.groupId === group.id);
      const check = validateGroupGenderMembers(group.genderCategory, members, fixedTeams);
      if (check.impossiblePairing) {
        const msg =
          check.blockReason === 'wrong_gender'
            ? copy.groupGenderStartBlockedWrong.replace('{group}', groupDisplayName(group, copy))
            : check.blockReason === 'mixed_fixed_teams'
              ? (check.invalidFixedTeams === 0 && fixedTeams
                  ? copy.teamPairMixedStartBlocked
                  : copy.groupGenderStartBlockedMixedFixed).replace('{group}', () => groupDisplayName(group, copy))
              : copy.groupGenderStartBlockedMixedMin.replace('{group}', groupDisplayName(group, copy));
        setStartBlock(msg);
        return;
      }
    }
    if (session.tournament && !replaceActive) {
      setPendingStart(draft);
      return;
    }
    const started = startTournamentFromDraft(assignDefaultGroups(draft));
    if (!started.ok) {
      setStartBlock(
        started.error.code === 'SUPER8_REQUIRES_EIGHT'
          ? copy.super8NeedEight
          : started.error.code === 'GROUP_GENDER_MISMATCH'
            ? copy.groupGenderWrongHint.replace('{count}', '1')
            : started.error.message.includes('even')
              ? copy.evenTeams
              : copy.errorGeneric,
      );
      return;
    }
    const id = `t${Date.now()}`;
    const scheduleDays = buildScheduleDaysFromDraft(draft.eventDate, draft.startTime, draft.endTime, draft.scheduleDays);
    const tournament: StoredTournament = {
      id,
      slug: id,
      title: draft.title.trim() || 'Parahyba Open',
      eventDate: draft.eventDate,
      completedAt: null,
      livestreams: livestreamsFromDraft(draft),
      engine: started.value,
      phase: 'upcoming',
      startTime: draft.startTime,
      endTime: draft.endTime,
      ...(scheduleDays.length >= 2 ? { scheduleDays } : {}),
      randomRounds: [],
      groupRandomRounds: {},
      queuedMatchIds: [],
      version: 1,
      isTest: isSuperAdmin && testMode,
    };
    const wantsPrivateTest = canCreatePrivateTest && (privateTestChoice || (isSuperAdmin && testMode));
    if (wantsPrivateTest) {
      tournament.isTest = true;
      tournament.isPrivateTest = true;
      tournament.createdByEmail = loginEmail ? loginEmail.trim().toLowerCase() : null;
      tournament.privateViewKey = null;
    }
    if (session.tournament) {
      void saveLocalTournament(session.tournament);
    }
    void saveLocalTournament(tournament);
    if (online) {
      void createRemoteTournament({
        id: tournament.id,
        slug: tournament.slug,
        title: tournament.title,
        eventDate: tournament.eventDate,
        format: tournament.engine.config.format === 'mexicano' ? 'mexicano' : 'americano',
        isTest: tournament.isTest,
        isPrivateTest: wantsPrivateTest,
      }).then((result) => {
        if (!wantsPrivateTest || !result.privateViewKey) {
          return;
        }
        rememberTestKey(tournament.slug, result.privateViewKey);
        const withKey = { ...tournament, privateViewKey: result.privateViewKey };
        void saveLocalTournament(withKey);
        setSession((currentSession) =>
          currentSession.tournament?.id === tournament.id
            ? { ...currentSession, tournament: { ...currentSession.tournament, privateViewKey: result.privateViewKey } }
            : currentSession,
        );
      });
    }
    setPrivateTestChoice(false);
    setStartBlock('');
    setMergeOpen(false);
    setPendingStart(null);
    setMenuOpen(false);
    setAdminOpen(false);
    setDraftTournamentId(tournament.id);
    update({ draft, tournament, view: 'live', pendingScores: {} });
  }

  const overviewTournaments = useMemo(() => {
    const me = loginEmail ? loginEmail.trim().toLowerCase() : null;
    // Local copies of private test tournaments are hidden from any other user on this device.
    const visibleLocally = (item: { isPrivateTest?: boolean; createdByEmail?: string | null }) =>
      item.isPrivateTest !== true || (me !== null && item.createdByEmail === me);
    const local = catalog.filter(visibleLocally).map(toOverviewTournament);
    if (session.tournament && visibleLocally(session.tournament) && !local.some((item) => item.id === session.tournament?.id)) {
      local.unshift(toOverviewTournament(session.tournament));
    }
    return mergeOverviewLists(local, remoteOverview, isSuperAdmin);
  }, [catalog, session.tournament, remoteOverview, isSuperAdmin, loginEmail]);

  async function openOverviewTournament(item: OverviewTournament) {
    if (session.tournament) {
      await saveLocalTournament(session.tournament);
    }
    const local = (await loadLocalTournaments()).find((row) => row.id === item.id || row.slug === item.slug);
    if (!local) {
      showToast(copy.needPlayers);
      return;
    }
    setAppPage(null);
    setAdminOpen(false);
    setDraftTournamentId(null);
    update({ tournament: local, view: 'live', pendingScores: {} });
    showToast(local.isTest ? copy.overviewOpenedTest : copy.overviewOpened);
  }

  async function deleteOverviewTournament(item: OverviewTournament) {
    if (online) {
      const remoteOk = await deleteRemoteTournament(item.id, isSuperAdmin && item.isTest && item.isPrivateTest !== true);
      const knownRemote = remoteOverview.some((row) => row.id === item.id);
      if (!remoteOk && knownRemote) {
        showToast(copy.overviewDeleteFailed);
        return;
      }
      if (remoteOk) {
        setRemoteOverview((rows) => rows.filter((row) => row.id !== item.id));
      }
    }
    if (session.tournament?.id === item.id) {
      setDraftTournamentId(null);
      update({ tournament: null, view: 'overview', pendingScores: {} });
    }
    await deleteLocalTournament(item.id);
    setCatalog((rows) => rows.filter((row) => row.id !== item.id));
    showToast(copy.overviewDeleted);
  }

  async function handleAdminLogout() {
    await logoutAdmin();
    setIsSuperAdmin(false);
    setLoginSignedIn(false);
    setLoginRole(null);
    setLoginUser(null);
    setLoginEmail(null);
    setOrganizerUser(null);
    setOrganizerIdentityRole(null);
    setTestMode(false);
    setAppPage((page) => (page === 'users' ? null : page));
    setRemoteOverview([]);
    if (session.tournament?.isTest) {
      setDraftTournamentId(null);
      const remaining = (await loadLocalTournaments()).find((row) => row.isTest !== true);
      if (remaining) {
        update({ tournament: remaining, view: 'overview', pendingScores: {} });
      } else {
        update({ tournament: null, view: 'overview', pendingScores: {} });
      }
    }
  }

  // Signed-in account shown inside the menu drawer (the former top session banners were removed).
  const menuAccount: { name: string | null; role: 'administrator' | 'organizer' | 'coOrganizer' } | null =
    publicReadOnly || inviteRoute
      ? null
      : loginSignedIn
        ? {
            name: loginUser ?? loginEmail,
            role: isSuperAdmin || loginRole === 'admin' ? 'administrator' : 'organizer',
          }
        : invites.loggedInAs || invites.sessionRole === 'co_organizer' || (organizerUser && organizerIdentityRole === 'co_organizer')
          ? { name: invites.loggedInAs || organizerUser, role: 'coOrganizer' }
          : organizerUser
            ? { name: organizerUser, role: 'organizer' }
            : null;
  const usersPageOpen = appPage === 'users' && isSuperAdmin;
  const spectatorSignInOpen = publicReadOnly && appPage === 'admin';
  const spectatorSignInUnavailable = spectatorSignInChecked && !adminApiAvailable;
  const resetActive = resetRoute.present && !publicReadOnly && !inviteRoute;
  const headerTitle = resetActive
    ? copy.resetTitle
    : usersPageOpen
    ? copy.usersTitle
    : appPage === 'system'
    ? copy.systemStatus
    : appPage === 'photos'
      ? copy.photoManageNav
    : appPage === 'sponsors'
      ? copy.sponsorsManageNav
    : appPage === 'versions'
      ? copy.versionsTitle
      : appPage === 'invite'
        ? copy.inviteOrganizer
        : appPage === 'install'
          ? copy.installApp
          : (appPage === 'admin' || adminRoute) && !loginSignedIn
            ? copy.adminTitle
      : tvOpen || session.view === 'live' || publicReadOnly
        ? activeTournament?.title || session.draft.title
        : session.view === 'overview'
          ? copy.headerOverview
          : copy.headerSetup;
  const headerInfo = appPage === 'versions'
    ? copy.headerAllVersions
    : appPage
      ? copy.headerAppWide
      : (session.view === 'live' || tvOpen || publicReadOnly) && activeTournament
        ? targetLabel(copy, session.draft, activeTournament)
        : session.view === 'live'
          ? targetLabel(copy, session.draft, session.tournament)
          : null;
  const shareKey =
    activeTournament?.isPrivateTest && activeTournament.privateViewKey
      ? activeTournament.privateViewKey
      : activeTournament?.isPrivateTest
        ? spectatorTestKey
        : null;
  const validActiveSlug =
    activeTournament?.slug && activeTournament.slug !== 'torneio' ? activeTournament.slug : null;
  const activeSlugSynced = Boolean(validActiveSlug && (offlineSync.syncedSlugs.has(validActiveSlug) || remoteMatch));
  const shareHref = validActiveSlug ? withTestKeyFragment(spectatorUrl(validActiveSlug), shareKey) : undefined;
  const tvShareHref =
    validActiveSlug && activeTournament?.isPrivateTest ? withTestKeyFragment(tvUrl(validActiveSlug), shareKey) : undefined;
  const shareBlockedReason: string | null = publicReadOnly
    ? null
    : !validActiveSlug
      ? copy.shareLinkUnsynced
      : !online && !activeSlugSynced
        ? copy.shareLinkOffline
        : !activeSlugSynced
          ? copy.shareLinkUnsynced
          : null;
  const setupDraftMatchesActiveTournament = Boolean(
    session.tournament &&
      draftTournamentId === session.tournament.id &&
      draftBelongsToTournament(session.draft, session.tournament),
  );
  const setupTournamentShareUrl = setupDraftMatchesActiveTournament ? (shareHref ?? null) : null;
  const handleShareBlocked = (reason: string) => {
    if (online && canPublishRemote) {
      offlineSync.syncNow();
    }
    showToast(reason);
  };
  const showSpectatorPreStart = Boolean(spectator && activeTournament && activeTournament.phase === 'upcoming');
  const sponsorsState = useSponsors({
    publicReadOnly,
    tournamentSlug: setupDraftMatchesActiveTournament || session.view !== 'setup' ? validActiveSlug : null,
    publicSponsors: activeTournament?.sponsors,
  });

  return (
    <GroupNameCopyContext.Provider value={copy}>
    <div className={tvOpen ? 'pp-root is-tv' : 'pp-root'} data-spectator={spectator ? '1' : undefined} data-public-tv={publicTv ? '1' : undefined}>
      <div className="pp-outer">
        <div className="pp-frame">
          <Header
            copy={copy}
            locale={session.locale}
            title={headerTitle}
            info={headerInfo}
            testBadge={
              !publicReadOnly && !appPage && activeTournament?.isPrivateTest && session.view !== 'overview' ? copy.privateTestBadge : null
            }
            menuOpen={menuOpen}
            tv={tvOpen}
            liveSyncStatus={tvOpen && !appPage && activeTournament ? refresh.liveSyncStatus : 'idle'}
            onLocale={(locale: Locale) => update({ locale })}
            onToggleMenu={() => setMenuOpen((open) => !open)}
          />

          {menuOpen ? (
            <AppMenu
              copy={copy}
              view={publicTv ? 'tv' : session.view}
              current={current}
              currentOpensSetup={!activeTournament}
              spectator={publicReadOnly}
              appPage={appPage}
              isSuperAdmin={isSuperAdmin}
              account={menuAccount}
              onSignOut={() => {
                setMenuOpen(false);
                if (loginSignedIn) {
                  void handleAdminLogout();
                  return;
                }
                void invites.handleLogout().then(() => {
                  setOrganizerUser(null);
                  setOrganizerIdentityRole(null);
                });
              }}
              onView={(view: AppView) => {
                if (publicReadOnly && view === 'setup') {
                  return;
                }
                setAppPage(null);
                setPhotosFromSystem(false);
                leaveAdminRoute();
                if (view === 'setup') {
                  setDraftTournamentId(null);
                }
                update({ view });
                setMenuOpen(false);
              }}
              onOpenCurrent={openCurrentTournament}
              onOpenTv={openTv}
              onOpenPage={openAppPage}
              adminPageOpen={adminRoute && !loginSignedIn}
              onInvite={() => openAppPage('invite')}
              onSpectatorSignIn={openSpectatorSignIn}
              onUsers={() => openAppPage('users')}
              onAdmin={() => {
                setMenuOpen(false);
                setAppPage('admin');
                setAdminOpen(true);
                if (typeof window !== 'undefined' && window.location.pathname !== '/admin') {
                  window.history.pushState({}, '', '/admin');
                  setRoute({ kind: 'admin' });
                }
              }}
              installHidden={pwaInstall.installed}
              onInstall={() => {
                void handleInstallApp();
              }}
            />
          ) : null}

          {!publicReadOnly && !tvOpen ? (
            <OnlineStatus copy={copy} online={online} pendingCount={offlineSync.pendingCount} onSyncNow={offlineSync.syncNow} />
          ) : null}

          {toast ? <div className="pp-toast">{toast}</div> : null}


          {isSuperAdmin && session.tournament?.isTest && session.view !== 'overview' && !publicReadOnly && !appPage ? (
            <div className="pp-test-banner" data-test-banner="1">
              <span>
                <strong>{copy.testBannerTitle}</strong>
                {copy.testBannerDetail}
              </span>
              <button type="button" className="pp-pill" onClick={() => update({ view: 'overview' })}>
                {copy.testBannerBack}
              </button>
            </div>
          ) : null}

          {pendingStart && !publicReadOnly && !appPage && (resetActive || publicReadOnly || inviteRoute || appPage || session.view !== 'setup' || (adminRoute && !loginSignedIn)) ? (
            <section className="pp-card" data-overwrite-confirm="1">
              <p>{copy.overwriteWarning}</p>
              <div className="pp-inline">
                <button
                  type="button"
                  className="pp-btn"
                  onClick={() => {
                    setPendingStart(null);
                    prepareFromDraft(session.draft, false, true);
                  }}
                >
                  {copy.confirmOverwrite}
                </button>
                <button type="button" className="pp-pill" onClick={() => setPendingStart(null)}>
                  {copy.cancelOverwrite}
                </button>
              </div>
            </section>
          ) : null}

          {!resetActive && !publicReadOnly && !inviteRoute && !appPage && session.view === 'setup' && !(adminRoute && !loginSignedIn) ? (
            <SetupScreen
              copy={copy}
              locale={session.locale}
              draft={session.draft}
              templates={templates}
              selectedTemplate={selectedTemplate}
              startBlock={startBlock}
              mergeOpen={mergeOpen}
              mergeSel={mergeSel}
              mergeName={mergeName}
              onChange={(draft) => update({ draft })}
              onSelectTemplate={setSelectedTemplate}
              onSaveTemplate={(name) => {
                const clean = name.trim();
                if (!clean) {
                  showToast(copy.templateNeedName);
                  return;
                }
                const existing = templates.find((item) => item.nameDe.toLowerCase() === clean.toLowerCase() || item.namePt.toLowerCase() === clean.toLowerCase());
                const id = existing?.id ?? `tpl-${Date.now().toString(36)}`;
                const next = existing ? templates.map((item) => (item.id === id ? snapshotTemplate(clean, id, session.draft) : item)) : [...templates, snapshotTemplate(clean, id, session.draft)];
                setTemplates(next);
                persistTemplates(next);
                setSelectedTemplate(id);
                showToast((existing ? copy.templateOverwritten : copy.templateSaved) + clean);
              }}
              onDeleteTemplate={() => {
                const selected = templates.find((item) => item.id === selectedTemplate);
                if (!selected) {
                  return;
                }
                const next = templates.filter((item) => item.id !== selected.id);
                setTemplates(next);
                persistTemplates(next);
                setSelectedTemplate('');
                showToast(copy.templateDeleted + templateDisplayName(selected, session.locale));
              }}
              onPrepare={() => prepareFromDraft()}
              onToast={showToast}
              onMergeToggle={(id) => setMergeSel((currentSel) => (currentSel.includes(id) ? currentSel.filter((item) => item !== id) : [...currentSel, id]))}
              onMergeAll={() => {
                const ids = activeGroups(session.draft).map((group) => group.id);
                setMergeSel((currentSel) => (ids.every((id) => currentSel.includes(id)) ? [] : ids));
              }}
              onMergeName={setMergeName}
              onMergeConfirm={() => {
                if (mergeSel.length < 2) {
                  return;
                }
                const target = mergeSel[0];
                if (!target) {
                  return;
                }
                const mergedName = mergeName.trim() || mergeSel.map((id) => session.draft.groups.find((group) => group.id === id)?.name ?? id).join(' / ');
                const nextDraft: SetupDraft = {
                  ...session.draft,
                  groups: session.draft.groups
                    .filter((group) => !mergeSel.includes(group.id) || group.id === target)
                    .map((group) => (group.id === target ? { ...group, name: mergedName, active: true } : group)),
                  players: session.draft.players.map((player) => (player.groupId && mergeSel.includes(player.groupId) ? { ...player, groupId: target } : player)),
                };
                update({ draft: nextDraft });
                setMergeOpen(false);
                prepareFromDraft(nextDraft);
              }}
              onMergeWithout={() => {
                setMergeOpen(false);
                prepareFromDraft(session.draft, true);
              }}
              onMergeClose={() => setMergeOpen(false)}
              overwriteOpen={pendingStart !== null}
              onOverwriteConfirm={() => {
                setPendingStart(null);
                // Use the current draft so edits made while the confirmation was open are respected.
                prepareFromDraft(session.draft, false, true);
              }}
              onOverwriteCancel={() => setPendingStart(null)}
              showPrivateTestOption={canCreatePrivateTest}
              privateTest={privateTestChoice || (isSuperAdmin && testMode)}
              onPrivateTest={(value) => {
                setPrivateTestChoice(value);
                if (!value) {
                  setTestMode(false);
                }
              }}
              tournamentShareUrl={setupTournamentShareUrl}
              tournamentShareBlockedReason={shareBlockedReason}
              onShareBlocked={handleShareBlocked}
              sponsorsSlot={
                <SetupSponsorsPanel
                  copy={copy}
                  clubSponsors={sponsorsState.clubSponsors}
                  tournamentSponsors={sponsorsState.tournamentSponsors}
                  visibilityOverrides={sponsorsState.visibilityOverrides}
                  canAddTournamentSponsor={sponsorsState.canAddTournamentSponsor}
                  onToggleVisibility={(sponsorId, visible) => void sponsorsState.toggleVisibility(sponsorId, visible)}
                  onAddTournamentSponsor={(input) => sponsorsState.addTournamentSponsor(input)}
                  onDeleteTournamentSponsor={(sponsorId) => void sponsorsState.deleteTournamentSponsor(sponsorId)}
                  onOpenClubSponsors={() => openAppPage('sponsors')}
                />
              }
              activeSponsors={sponsorsState.activeSponsors}
              coOrganizersSlot={coSlot}
            />
          ) : null}

          {!resetActive && !tvOpen && !inviteRoute && !appPage && showSpectatorPreStart && activeTournament && !(adminRoute && !loginSignedIn) ? (
            <PreStartPreview
              copy={copy}
              locale={session.locale}
              tournament={activeTournament}
              liveSyncStatus={refresh.liveSyncStatus}
              shareHref={shareHref}
            />
          ) : null}

          {!resetActive && !tvOpen && !inviteRoute && !appPage && (session.view === 'live' || spectator) && activeTournament && !showSpectatorPreStart && !(adminRoute && !loginSignedIn) ? (
            <>
              <LiveScreen
                copy={copy}
                locale={session.locale}
                tournament={activeTournament}
                pendingScores={publicReadOnly ? {} : session.pendingScores}
                readOnly={publicReadOnly}
                spectator={spectator}
                organizerName={organizerUser ?? loginUser}
                liveSyncStatus={refresh.liveSyncStatus}
                viewerFilter={viewerFilter}
                shareHref={shareHref}
                shareBlockedReason={shareBlockedReason}
                onShareBlocked={handleShareBlocked}
                tvShareHref={tvShareHref}
                onViewerFilter={setViewerFilter}
                onPending={(pendingScores: Record<string, ScoreDraft>) => {
                  if (!publicReadOnly) {
                    update({ pendingScores });
                  }
                }}
                onTournament={(tournament, pendingScores) => {
                  if (!publicReadOnly) {
                    update({ tournament: { ...tournament, version: tournament.version + 1 }, pendingScores: pendingScores ?? session.pendingScores });
                  }
                }}
                onSetup={() => update({ view: 'setup' })}
                onOpenTv={openTv}
                onToast={showToast}
                coOrganizersSlot={publicReadOnly ? undefined : coSlot}
                photosSlot={
                  activeTournament.slug ? (
                    <PhotoGallery
                      copy={copy}
                      locale={session.locale}
                      slug={activeTournament.slug}
                      organizer={!publicReadOnly && !spectator}
                      testKey={spectatorTestKey ?? activeTournament.privateViewKey ?? null}
                      onToast={showToast}
                    />
                  ) : null
                }
              />
              <SponsorBar copy={copy} sponsors={sponsorsState.activeSponsors} />
            </>
          ) : null}

          {!resetActive && tvOpen && !appPage && activeTournament ? (
            <TvScreen
              copy={copy}
              tournament={activeTournament}
              sponsors={sponsorsState.activeSponsors}
            />
          ) : null}

          {!resetActive && publicReadOnly && !appPage && !activeTournament ? (
            <section className="pp-card" data-spectator-missing="1">
              <p>{copy.spectatorNotFound}</p>
            </section>
          ) : null}

          {!resetActive && !publicReadOnly && !inviteRoute && !appPage && session.view === 'live' && !session.tournament ? (
            <section className="pp-card">
              <p>{copy.needPlayers}</p>
            </section>
          ) : null}

          {!resetActive && !publicReadOnly && !inviteRoute && (!appPage || appPage === 'admin') && (adminRoute && !loginSignedIn) ? (
            <AdminLogin
              copy={copy}
              unavailable={!adminApiAvailable}
              initialEmail={loginPrefillEmail}
              onSubmit={async (email, password) => {
                const result = await loginAdmin(email, password);
                if (result.ok) {
                  setIsSuperAdmin(result.isSuperAdmin);
                  setLoginSignedIn(true);
                  setLoginRole(result.role ?? (result.isSuperAdmin ? 'admin' : 'organizer'));
                  setLoginUser(result.displayName ?? result.email ?? email);
                  setLoginEmail(result.email ?? email);
                  setLoginPrefillEmail('');
                  setAdminApiAvailable(true);
                  setAppPage(null);
                  setAdminOpen(false);
                  update({ view: 'overview' });
                  if (typeof window !== 'undefined') {
                    window.history.replaceState({}, '', '/');
                    setRoute({ kind: 'app' });
                  }
                  return 'ok';
                }
                if (result.status === 429) return 'limited';
                if (result.status === 0 || result.status === 404 || result.status === 405) return 'unavailable';
                return 'failed';
              }}
              onCancel={() => {
                setAppPage(null);
                setAdminOpen(false);
                if (typeof window !== 'undefined') {
                  window.history.replaceState({}, '', '/');
                  setRoute({ kind: 'app' });
                }
              }}
            />
          ) : null}

          {!resetActive && !publicReadOnly && !inviteRoute && !appPage && session.view === 'overview' && !(adminRoute && !loginSignedIn) ? (
            <TournamentOverview
              copy={copy}
              tournaments={overviewTournaments}
              isSuperAdmin={isSuperAdmin}
              testMode={testMode}
              onTestMode={setTestMode}
              onOpen={(item) => {
                void openOverviewTournament(item);
              }}
              onCreate={() => {
                if (session.tournament) {
                  void saveLocalTournament(session.tournament);
                }
                setTestMode(false);
                setPrivateTestChoice(false);
                setDraftTournamentId(null);
                update({ view: 'setup', draft: emptyDraft(todayIso()) });
              }}
              onCreateTest={() => {
                if (session.tournament) {
                  void saveLocalTournament(session.tournament);
                }
                setTestMode(true);
                setPrivateTestChoice(true);
                setDraftTournamentId(null);
                update({ view: 'setup', draft: emptyDraft(todayIso()) });
              }}
              onDelete={(item) => {
                void deleteOverviewTournament(item);
              }}
            />
          ) : null}

          {resetActive ? (
            <PasswordResetView
              copy={copy}
              token={resetRoute.token}
              onDone={(email) => {
                setResetRoute({ present: false, token: null });
                setLoginPrefillEmail(email ?? '');
                setAppPage(null);
                setAdminOpen(true);
                if (typeof window !== 'undefined') {
                  window.history.replaceState({}, '', '/admin');
                  setRoute({ kind: 'admin' });
                }
              }}
            />
          ) : null}

          {usersPageOpen && !resetActive && !publicReadOnly && !inviteRoute ? (
            <UserManagement
              copy={copy}
              currentEmail={loginEmail}
              onBack={closeAppPage}
              onToast={showToast}
            />
          ) : null}

          {appPage === 'system' && !publicReadOnly ? (
            <SystemStatusPage
              copy={copy}
              locale={session.locale}
              onBack={closeAppPage}
              onManagePhotos={() => {
                setPhotosFromSystem(true);
                setAppPage('photos');
              }}
            />
          ) : null}

          {appPage === 'photos' && !publicReadOnly ? (
            <PhotoManagePage
              copy={copy}
              locale={session.locale}
              onBack={() => {
                if (photosFromSystem) {
                  setPhotosFromSystem(false);
                  setAppPage('system');
                  return;
                }
                closeAppPage();
              }}
            />
          ) : null}

          {appPage === 'sponsors' && !publicReadOnly ? (
            <SponsorManagePage
              copy={copy}
              isSuperAdmin={isSuperAdmin}
              previewSponsors={sponsorsState.previewClubSponsors}
              onPreviewSponsorsChange={sponsorsState.setPreviewClubSponsors}
              onSponsorsChanged={() => void sponsorsState.refreshSponsors()}
              onBack={closeAppPage}
              onToast={showToast}
            />
          ) : null}

          {appPage === 'versions' ? (
            <VersionHistoryPage copy={copy} locale={session.locale} onBack={closeAppPage} />
          ) : null}

          {appPage === 'install' && !pwaInstall.installed && !resetActive && !inviteRoute ? (
            <InstallGuidePage copy={copy} ios={isIosDevice()} onBack={closeAppPage} />
          ) : null}

          {appPage === 'invite' && !resetActive && !publicReadOnly && !inviteRoute ? (
            <div data-app-page="invite" className="pp-app-page">
              <div className="pp-app-back">
                <button type="button" className="pp-pill" data-app-back="1" onClick={closeAppPage}>
                  {'← ' + copy.sysBack}
                </button>
              </div>
              <div className="pp-menu-page-title">{'🔗 ' + copy.inviteOrganizer + ' · ' + (session.tournament?.title || session.draft.title || 'Parahyba Open')}</div>
              {invitePanel}
            </div>
          ) : null}

          {spectatorSignInOpen ? (
            <div data-app-page="admin" data-spectator-signin="1" className="pp-app-page">
              <div className="pp-app-back">
                <button type="button" className="pp-pill" data-app-back="1" onClick={closeAppPage}>
                  {'← ' + copy.sysBack}
                </button>
              </div>
              <AdminLogin
                copy={copy}
                unavailable={spectatorSignInUnavailable}
                onSubmit={submitSpectatorSignIn}
                onCancel={closeAppPage}
              />
            </div>
          ) : null}

          {inviteRoute ? (
            <InviteActivation
              copy={copy}
              hostPath={
                typeof window === 'undefined'
                  ? route.kind === 'invite'
                    ? invitePath(route.slug)
                    : '/'
                  : `${window.location.host}${route.kind === 'invite' ? invitePath(route.slug) : '/'}`
              }
              state={invites.activation === 'idle' ? 'confirm' : invites.activation}
              deadReason={invites.deadReason}
              tournamentTitle={invites.preview?.tournamentTitle || (route.kind === 'invite' ? route.slug : copy.spectatorNotFound)}
              personName={invites.preview?.name || ''}
              role={invites.preview?.role || 'co_organizer'}
              onActivate={() => {
                void invites.handleActivate();
              }}
              onCancel={() => {
                window.location.assign(route.kind === 'invite' ? `/t/${route.slug}` : '/');
              }}
              onClose={() => {
                invites.setActivation('idle');
                window.location.assign('/');
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
    </GroupNameCopyContext.Provider>
  );
}

export default App;
