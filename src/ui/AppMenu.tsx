import type { CopyBundle, Locale } from '../i18n.ts';
import type { MenuCurrentResult } from '../state/menuCurrent.ts';
import type { AppView } from '../state/storage.ts';
import { TEMPLATES } from '../state/templates.ts';

interface AppMenuProps {
  copy: CopyBundle;
  locale: Locale;
  view: AppView;
  current: MenuCurrentResult | null;
  currentOpensSetup: boolean;
  onView: (view: AppView) => void;
  onDemo: () => void;
  onTemplate: (id: string) => void;
}

export function AppMenu({ copy, locale, view, current, currentOpensSetup, onView, onDemo, onTemplate }: AppMenuProps) {
  const badge =
    current?.kind === 'running' ? copy.currentRunning : current?.kind === 'open' ? copy.currentOpen : copy.currentRecent;

  return (
    <nav className="pp-menu" aria-label={copy.menuLabel}>
      <div className="pp-menu-kicker">{copy.menuLabel}</div>
      {current ? (
        <button
          type="button"
          className="pp-current-card"
          data-menu-current="1"
          onClick={() => onView(currentOpensSetup ? 'setup' : 'live')}
        >
          <span className="pp-badge">{badge}</span>
          <strong>{current.tournament.title}</strong>
          <span className="pp-muted">
            {current.tournament.date} · {current.tournament.format} · {copy.openTournament}
          </span>
        </button>
      ) : (
        <p className="pp-hint">{copy.noActiveTournament}</p>
      )}
      <button type="button" className={view === 'setup' ? 'pp-menu-item is-active' : 'pp-menu-item'} onClick={() => onView('setup')}>
        <strong>{copy.setupNav}</strong>
        <span>{copy.setupNavDetail}</span>
      </button>
      <button type="button" className={view === 'live' ? 'pp-menu-item is-active' : 'pp-menu-item'} onClick={() => onView('live')}>
        <strong>{copy.liveNav}</strong>
        <span>{copy.liveNavDetail}</span>
      </button>
      <button
        type="button"
        className={view === 'standings' ? 'pp-menu-item is-active' : 'pp-menu-item'}
        onClick={() => onView('standings')}
      >
        <strong>{copy.standingsNav}</strong>
        <span>{copy.standingsNavDetail}</span>
      </button>
      <button type="button" className="pp-menu-item" data-demo-preset="1" onClick={onDemo}>
        <strong>{copy.demoPreset}</strong>
        <span>{copy.demoPresetDetail}</span>
      </button>
      <div className="pp-menu-kicker">{copy.templatesNav}</div>
      {TEMPLATES.map((template) => (
        <button key={template.id} type="button" className="pp-menu-item" onClick={() => onTemplate(template.id)}>
          <strong>{locale === 'de' ? template.nameDe : template.namePt}</strong>
          <span>{copy.applyTemplate}</span>
        </button>
      ))}
    </nav>
  );
}
