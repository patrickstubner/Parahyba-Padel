import type { CopyBundle, Locale } from '../i18n.ts';
import { isSupportedLocale } from '../i18n.ts';

interface HeaderProps {
  copy: CopyBundle;
  locale: Locale;
  title: string;
  subtitle: string;
  menuOpen: boolean;
  onLocale: (locale: Locale) => void;
  onToggleMenu: () => void;
}

export function Header({ copy, locale, title, subtitle, menuOpen, onLocale, onToggleMenu }: HeaderProps) {
  return (
    <header className="pp-header">
      <div className="pp-brand">
        <img src="/icons/icon-192.png" alt="Parahyba Padel" className="pp-logo" width={40} height={40} />
        <div className="pp-brand-text">
          <strong>{title}</strong>
          <p className="pp-tagline">{subtitle}</p>
        </div>
      </div>
      <div className="pp-header-actions">
        <label className="pp-lang">
          <span className="sr-only">{copy.languageLabel}</span>
          <select
            aria-label={copy.languageLabel}
            className="pp-lang-select"
            value={locale}
            onChange={(event) => {
              const next = event.target.value;
              if (isSupportedLocale(next)) {
                onLocale(next);
              }
            }}
          >
            <option value="pt-BR">PT-BR</option>
            <option value="de">DE</option>
          </select>
        </label>
        <button
          type="button"
          className={menuOpen ? 'pp-menu-btn is-open' : 'pp-menu-btn'}
          aria-label={menuOpen ? copy.closeMenu : copy.openMenu}
          aria-expanded={menuOpen}
          onClick={onToggleMenu}
        >
          {menuOpen ? '×' : '☰'}
        </button>
      </div>
    </header>
  );
}
