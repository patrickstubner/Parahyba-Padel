import { APP_VERSION, type CopyBundle } from '../i18n.ts';
import type { MenuCurrentResult } from '../state/menuCurrent.ts';
import type { AppView } from '../state/storage.ts';

interface AppMenuProps {
  copy: CopyBundle;
  view: AppView;
  current: MenuCurrentResult | null;
  currentOpensSetup: boolean;
  onView: (view: AppView) => void;
  onOpenCurrent: () => void;
  onSoon: (message: string) => void;
}

function formatMenuDate(iso: string): string {
  const parts = iso.slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : iso;
}

export function AppMenu({ copy, view, current, currentOpensSetup, onView, onOpenCurrent, onSoon }: AppMenuProps) {
  const badge =
    current?.kind === 'running' ? copy.currentRunning : current?.kind === 'open' ? copy.currentOpen : copy.currentRecent;

  return (
    <nav className="pp-menu" aria-label={copy.menuLabel}>
      <div className="pp-menu-kicker">
        {copy.menuLabel} · {copy.menuOrganizer}
      </div>
      {current ? (
        <button type="button" className="pp-current-card" data-menu-current="1" onClick={onOpenCurrent}>
          <span className={current.kind === 'recent' ? 'pp-badge is-recent' : 'pp-badge'}>{badge}</span>
          <strong>{current.tournament.title}</strong>
          <span className="pp-muted">
            {formatMenuDate(current.tournament.date)} · {current.tournament.format} · {copy.openTournament} ›
          </span>
        </button>
      ) : null}
      {current ? (
        <button type="button" className="pp-menu-item" data-menu-tv="1" onClick={() => onSoon(copy.comingSoon)}>
          <strong>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#D8F028" strokeWidth={2.1} aria-hidden="true">
                <rect x="2.5" y="5" width="19" height="13" rx="2" />
                <path d="M8.5 21h7" />
              </svg>
              {copy.tvMode}
            </span>
          </strong>
          <span>{copy.tvModeDetail}</span>
        </button>
      ) : null}
      <button
        type="button"
        className={view === 'setup' ? 'pp-menu-item is-active' : 'pp-menu-item'}
        onClick={() => onView('setup')}
      >
        <strong>{copy.newTournament}</strong>
        <span>{copy.newTournamentDetail}</span>
      </button>
      <button
        type="button"
        className={view === 'overview' ? 'pp-menu-item is-active' : 'pp-menu-item'}
        onClick={() => onSoon(copy.overviewSoon)}
      >
        <strong>{copy.tournamentsNav}</strong>
        <span>{copy.tournamentsNavDetail}</span>
      </button>
      <button type="button" className="pp-menu-item is-lime" data-menu-invite="1" onClick={() => onSoon(copy.coOrganizersSoon)}>
        <strong>{'🔗 ' + copy.inviteOrganizer}</strong>
        <span>{copy.inviteOrganizerDetail}</span>
      </button>
      <button type="button" className="pp-menu-item" data-menu-sys="1" onClick={() => onSoon(copy.comingSoon)}>
        <strong>{'📊 ' + copy.systemStatus}</strong>
        <span>{copy.systemStatusDetail}</span>
      </button>
      <button type="button" className="pp-menu-item" onClick={() => onSoon(copy.comingSoon)}>
        <strong>{'📲 ' + copy.installApp}</strong>
        <span>{copy.installAppDetail}</span>
      </button>
      <button type="button" className="pp-menu-item" onClick={() => onSoon(copy.comingSoon)}>
        <strong>
          {copy.versionLabel} {APP_VERSION} ›
        </strong>
      </button>
      {currentOpensSetup ? null : null}
    </nav>
  );
}
