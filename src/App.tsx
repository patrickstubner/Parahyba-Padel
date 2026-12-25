import { useEffect, useMemo, useState } from 'react';
import './App.css';
import { APP_VERSION, COPY, type Locale } from './i18n.ts';
import { todayIso } from './state/ids.ts';
import { getMenuCurrentTournament, type MenuTournament } from './state/menuCurrent.ts';
import { applyTemplate, emptyDraft, TEMPLATES, type SetupDraft } from './state/templates.ts';
import { draftHasInvalidLivestream, livestreamsFromDraft, startTournamentFromDraft } from './state/draftOps.ts';
import { loadSession, saveSession, type AppSession, type AppView, type StoredTournament } from './state/storage.ts';
import type { ScoreDraft } from './state/scoreDraft.ts';
import type { TournamentState } from './engine/types.ts';
import { Header } from './ui/Header.tsx';
import { AppMenu } from './ui/AppMenu.tsx';
import { SetupScreen } from './ui/SetupScreen.tsx';
import { LiveScreen, advanceRound } from './ui/LiveScreen.tsx';
import { StandingsTable } from './ui/StandingsTable.tsx';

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
  if (tournament.engine.status === 'completed' || tournament.completedAt) {
    return 'done';
  }
  if (tournament.engine.status === 'live') {
    return 'running';
  }
  return 'open';
}

export function App() {
  const [session, setSession] = useState<AppSession>(() => loadSession(fallbackSession()));
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState('');
  const [roundAnimKey, setRoundAnimKey] = useState(0);
  const [pendingStart, setPendingStart] = useState<SetupDraft | null>(null);
  const copy = COPY[session.locale];

  useEffect(() => {
    saveSession(session);
    document.documentElement.lang = session.locale;
  }, [session]);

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

  function requestStart(draft = session.draft) {
    if (session.tournament) {
      setPendingStart(draft);
      setMenuOpen(false);
      return;
    }
    startFromDraft(draft);
  }

  function startFromDraft(draft = session.draft) {
    if (draftHasInvalidLivestream(draft)) {
      setError(copy.livestreamInvalid);
      return;
    }
    const started = startTournamentFromDraft(draft);
    if (!started.ok) {
      if (started.error.code === 'SUPER8_REQUIRES_EIGHT') {
        setError(copy.super8NeedEight);
      } else if (started.error.message.includes('even number')) {
        setError(copy.evenTeams);
      } else if (started.error.code === 'INVALID_PLAYER_COUNT') {
        setError(copy.needPlayers);
      } else {
        setError(copy.errorGeneric);
      }
      return;
    }
    const tournament: StoredTournament = {
      id: `t${Date.now()}`,
      title: draft.title.trim() || 'Parahyba Open',
      eventDate: draft.eventDate,
      completedAt: null,
      livestreams: livestreamsFromDraft(draft),
      engine: started.value,
    };
    setError('');
    setMenuOpen(false);
    setPendingStart(null);
    update({ draft, tournament, view: 'live', pendingScores: {} });
  }

  function startDemo() {
    const template = TEMPLATES.find((item) => item.demo) ?? TEMPLATES[0];
    if (!template) {
      return;
    }
    const draft = applyTemplate(template, session.locale, session.draft.eventDate);
    requestStart(draft);
  }

  function applyTemplateById(id: string) {
    const template = TEMPLATES.find((item) => item.id === id);
    if (!template) {
      return;
    }
    update({
      draft: applyTemplate(template, session.locale, session.draft.eventDate),
      view: 'setup',
    });
    setMenuOpen(false);
  }

  function setEngine(engine: TournamentState, pendingScores = session.pendingScores) {
    if (!session.tournament) {
      return;
    }
    update({
      tournament: { ...session.tournament, engine },
      pendingScores,
    });
  }

  function handleAdvance(groupId: string | null) {
    if (!session.tournament) {
      return;
    }
    const next = advanceRound(session.tournament.engine, groupId);
    if (!next) {
      setError(copy.errorGeneric);
      return;
    }
    setError('');
    setRoundAnimKey((value) => value + 1);
    setEngine(next, {});
  }

  const headerTitle = session.tournament?.title || 'Parahyba Padel';
  const headerSubtitle =
    session.view === 'setup'
      ? copy.setupTitle
      : session.view === 'standings'
        ? copy.standingsTitle
        : copy.liveTitle;

  return (
    <div className="pp-shell">
      <Header
        copy={copy}
        locale={session.locale}
        title={headerTitle}
        subtitle={headerSubtitle}
        menuOpen={menuOpen}
        onLocale={(locale: Locale) => update({ locale })}
        onToggleMenu={() => setMenuOpen((open) => !open)}
      />

      {menuOpen ? (
        <AppMenu
          copy={copy}
          locale={session.locale}
          view={session.view}
          current={current}
          currentOpensSetup={!session.tournament}
          onView={(view: AppView) => {
            update({ view });
            setMenuOpen(false);
          }}
          onDemo={startDemo}
          onTemplate={applyTemplateById}
        />
      ) : null}

      <p className="pp-offline">{copy.savedOffline}</p>
      {error ? <p className="pp-error">{error}</p> : null}
      {pendingStart ? (
        <section className="pp-card" data-overwrite-confirm="1">
          <p>{copy.overwriteWarning}</p>
          <div className="pp-inline">
            <button
              type="button"
              className="pp-btn"
              onClick={() => {
                startFromDraft(pendingStart);
              }}
            >
              {copy.confirmOverwrite}
            </button>
            <button type="button" className="pp-btn-ghost" onClick={() => setPendingStart(null)}>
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
          error={error}
          onChange={(draft) => update({ draft })}
          onStart={() => requestStart()}
          onDemo={startDemo}
        />
      ) : null}

      {session.view === 'live' && session.tournament ? (
        <LiveScreen
          copy={copy}
          tournament={session.tournament}
          pendingScores={session.pendingScores}
          showStandings
          roundAnimKey={roundAnimKey}
          onPending={(pendingScores: Record<string, ScoreDraft>) => update({ pendingScores })}
          onEngine={setEngine}
          onAdvance={handleAdvance}
        />
      ) : null}

      {session.view === 'live' && !session.tournament ? (
        <section className="pp-card">
          <p>{copy.needPlayers}</p>
          <button type="button" className="pp-btn" onClick={startDemo}>
            {copy.demoPreset}
          </button>
        </section>
      ) : null}

      {session.view === 'standings' && session.tournament ? (
        <StandingsTable copy={copy} state={session.tournament.engine} />
      ) : null}

      {session.view === 'standings' && !session.tournament ? (
        <section className="pp-card">
          <p>{copy.noActiveTournament}</p>
        </section>
      ) : null}

      <footer className="pp-footer">
        <span>Parahyba Padel</span>
        <span>
          {copy.versionLabel} v{APP_VERSION}
        </span>
      </footer>
    </div>
  );
}

export default App;
