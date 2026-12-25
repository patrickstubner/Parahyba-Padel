import { useEffect, useMemo, useState } from 'react';
import './App.css';
import { COPY, type Locale } from './i18n.ts';
import { todayIso } from './state/ids.ts';
import { getMenuCurrentTournament, type MenuTournament } from './state/menuCurrent.ts';
import {
  emptyDraft,
  loadTemplates,
  persistTemplates,
  snapshotTemplate,
  type SetupDraft,
  type TournamentTemplate,
} from './state/templates.ts';
import { activeGroups, assignDefaultGroups, draftHasInvalidLivestream, livestreamsFromDraft, startTournamentFromDraft } from './state/draftOps.ts';
import { loadSession, saveSession, type AppSession, type AppView, type StoredTournament } from './state/storage.ts';
import type { ScoreDraft } from './state/scoreDraft.ts';
import { Header } from './ui/Header.tsx';
import { AppMenu } from './ui/AppMenu.tsx';
import { SetupScreen } from './ui/SetupScreen.tsx';
import { LiveScreen } from './ui/LiveScreen.tsx';

function fallbackSession(): AppSession {
  return {
    version: 1,
    locale: 'pt-BR',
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

export function App() {
  const [session, setSession] = useState<AppSession>(() => loadSession(fallbackSession()));
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [online, setOnline] = useState(true);
  const [pendingChanges, setPendingChanges] = useState(0);
  const [templates, setTemplates] = useState<TournamentTemplate[]>(() => loadTemplates());
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [startBlock, setStartBlock] = useState('');
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSel, setMergeSel] = useState<string[]>([]);
  const [mergeName, setMergeName] = useState('');
  const [pendingStart, setPendingStart] = useState<SetupDraft | null>(null);
  const copy = COPY[session.locale];

  useEffect(() => {
    saveSession(session);
    document.documentElement.lang = session.locale;
  }, [session]);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const current = useMemo(() => {
    const tournaments: MenuTournament[] = [];
    if (session.tournament) {
      tournaments.push({
        id: session.tournament.id,
        title: session.tournament.title,
        date: session.tournament.eventDate,
        status: menuStatus(session.tournament),
        completedAt: session.tournament.completedAt ?? undefined,
        format: session.tournament.engine.config.format === 'mexicano' ? 'Mexicano' : 'Americano',
      });
    } else if (session.draft.players.length > 0) {
      tournaments.push({
        id: 'draft',
        title: session.draft.title,
        date: session.draft.eventDate,
        status: 'open',
        format: session.draft.format === 'mexicano' ? 'Mexicano' : 'Americano',
      });
    }
    return getMenuCurrentTournament(tournaments, new Date());
  }, [session.draft, session.tournament]);

  function update(patch: Partial<AppSession>) {
    setSession((currentSession) => ({ ...currentSession, ...patch }));
  }

  function showToast(message: string) {
    setToast(message);
  }

  function prepareFromDraft(draft = session.draft, skipSmall = false, replaceActive = false) {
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
    if (session.tournament && !replaceActive) {
      setPendingStart(draft);
      return;
    }
    const started = startTournamentFromDraft(assignDefaultGroups(draft));
    if (!started.ok) {
      setStartBlock(started.error.code === 'SUPER8_REQUIRES_EIGHT' ? copy.super8NeedEight : started.error.message.includes('even') ? copy.evenTeams : copy.errorGeneric);
      return;
    }
    const tournament: StoredTournament = {
      id: `t${Date.now()}`,
      title: draft.title.trim() || 'Parahyba Open',
      eventDate: draft.eventDate,
      completedAt: null,
      livestreams: livestreamsFromDraft(draft),
      engine: started.value,
      phase: 'upcoming',
      startTime: draft.startTime,
      endTime: draft.endTime,
      randomRounds: [],
      groupRandomRounds: {},
      queuedMatchIds: [],
    };
    setStartBlock('');
    setMergeOpen(false);
    setPendingStart(null);
    setMenuOpen(false);
    update({ draft, tournament, view: 'live', pendingScores: {} });
  }

  const headerTitle =
    session.view === 'overview' ? copy.headerOverview : session.view === 'setup' ? copy.headerSetup : session.tournament?.title || session.draft.title;
  const headerInfo = session.view === 'live' ? targetLabel(copy, session.draft, session.tournament) : null;

  return (
    <div className="pp-root">
      <div className="pp-outer">
        <div className="pp-frame">
          <Header
            copy={copy}
            locale={session.locale}
            title={headerTitle}
            info={headerInfo}
            menuOpen={menuOpen}
            onLocale={(locale: Locale) => update({ locale })}
            onToggleMenu={() => setMenuOpen((open) => !open)}
            onSoon={() => showToast(copy.langSoonToast)}
          />

          {menuOpen ? (
            <AppMenu
              copy={copy}
              view={session.view}
              current={current}
              currentOpensSetup={!session.tournament}
              onView={(view: AppView) => {
                update({ view });
                setMenuOpen(false);
              }}
              onOpenCurrent={() => {
                update({ view: session.tournament ? 'live' : 'setup' });
                setMenuOpen(false);
              }}
              onSoon={(message) => {
                showToast(message);
                setMenuOpen(false);
              }}
            />
          ) : null}

          <div className="pp-online">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <span className="pp-online-dot" style={{ background: online ? '#D8F028' : '#FF9B1A' }} />
              {online ? copy.onlineSynced : `${copy.offlinePending}${pendingChanges}`}
            </span>
            <span className="pp-inline">
              {!online ? (
                <button
                  type="button"
                  className="pp-link-btn"
                  style={{ color: '#D8F028' }}
                  onClick={() => {
                    setOnline(true);
                    setPendingChanges(0);
                  }}
                >
                  {copy.syncNow}
                </button>
              ) : null}
              <button
                type="button"
                className="pp-link-btn"
                style={{ color: '#C9D8F5', textDecoration: 'underline', fontWeight: 700 }}
                onClick={() => {
                  if (online) {
                    setOnline(false);
                    setPendingChanges((count) => count + 1);
                  } else {
                    setOnline(true);
                    setPendingChanges(0);
                  }
                }}
              >
                {online ? copy.testOffline : copy.backOnline}
              </button>
            </span>
          </div>

          {toast ? <div className="pp-toast">{toast}</div> : null}

          {pendingStart ? (
            <section className="pp-card" data-overwrite-confirm="1">
              <p>{copy.overwriteWarning}</p>
              <div className="pp-inline">
                <button
                  type="button"
                  className="pp-btn"
                  onClick={() => {
                    const draft = pendingStart;
                    setPendingStart(null);
                    prepareFromDraft(draft, false, true);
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

          {session.view === 'setup' ? (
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
                showToast(copy.templateDeleted + (session.locale === 'de' ? selected.nameDe : selected.namePt));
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
            />
          ) : null}

          {session.view === 'live' && session.tournament ? (
            <LiveScreen
              copy={copy}
              locale={session.locale}
              tournament={session.tournament}
              pendingScores={session.pendingScores}
              onPending={(pendingScores: Record<string, ScoreDraft>) => update({ pendingScores })}
              onTournament={(tournament, pendingScores) => update({ tournament, pendingScores: pendingScores ?? session.pendingScores })}
              onSetup={() => update({ view: 'setup' })}
              onToast={showToast}
            />
          ) : null}

          {session.view === 'live' && !session.tournament ? (
            <section className="pp-card">
              <p>{copy.needPlayers}</p>
            </section>
          ) : null}

          {session.view === 'overview' ? (
            <section className="pp-card">
              <div className="pp-section-title">{copy.headerOverview}</div>
              <p className="pp-hint">{copy.overviewSoon}</p>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default App;
