import { useEffect, useRef, useState } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import { ParahybaLogo } from './Logo.tsx';

interface HeaderProps {
  copy: CopyBundle;
  locale: Locale;
  title: string;
  info: string | null;
  menuOpen: boolean;
  tv?: boolean;
  /** Display name or email of the signed-in user, or null when nobody is signed in. */
  signedInUser?: string | null;
  /** Badge text shown next to the title for a private test tournament (e.g. `Test` / `Teste`). */
  testBadge?: string | null;
  onLocale: (locale: Locale) => void;
  onToggleMenu: () => void;
  onSoon: () => void;
}

export function Header({
  copy,
  locale,
  title,
  info,
  menuOpen,
  tv = false,
  signedInUser = null,
  testBadge = null,
  onLocale,
  onToggleMenu,
  onSoon,
}: HeaderProps) {
  const [langOpen, setLangOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!langOpen) {
      return;
    }
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (wrapRef.current && target && !wrapRef.current.contains(target)) {
        setLangOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [langOpen]);

  const options: Array<{ code: string; flag: string; label: string; soon: boolean; locale?: Locale }> = [
    { code: 'de', flag: '🇩🇪', label: 'DE · Deutsch', soon: false, locale: 'de' },
    { code: 'pt', flag: '🇧🇷', label: 'PT · Português', soon: false, locale: 'pt-BR' },
    { code: 'en', flag: '🇬🇧', label: locale === 'de' ? 'EN · English (bald)' : 'EN · English (em breve)', soon: true },
    { code: 'es', flag: '🇪🇸', label: locale === 'de' ? 'ES · Español (bald)' : 'ES · Español (em breve)', soon: true },
  ];

  return (
    <header className="pp-header" data-app-header="1">
      <span className="pp-logo">
        <ParahybaLogo size={38} />
      </span>
      <div className="pp-header-text">
        <div className="pp-kicker" data-header-club="1">
          {copy.clubKicker}
        </div>
        <div className="pp-header-title" data-header-title="1" style={tv ? { fontSize: 22 } : undefined}>
          {title}
          {testBadge ? (
            <span className="pp-test-badge is-private-test pp-header-test-badge" data-header-test-badge="1">
              {testBadge}
            </span>
          ) : null}
        </div>
        {info ? (
          <div className="pp-header-info" data-header-info="1">
            {info}
          </div>
        ) : null}
        {signedInUser && !tv ? (
          <div
            className="pp-header-user"
            data-header-user="1"
            title={`${copy.headerSignedIn} ${signedInUser}`}
            aria-label={`${copy.headerSignedIn} ${signedInUser}`}
          >
            <span aria-hidden="true">👤</span>
            <span className="pp-header-user-name">{signedInUser}</span>
          </div>
        ) : null}
      </div>
      <div className="pp-header-actions">
        <div className="pp-lang-wrap" ref={wrapRef}>
          <button
            type="button"
            className={langOpen ? 'pp-lang-btn is-open' : 'pp-lang-btn'}
            data-lang-button="1"
            aria-haspopup="listbox"
            aria-expanded={langOpen}
            aria-label={copy.languageLabel}
            onClick={() => setLangOpen((open) => !open)}
          >
            <span aria-hidden="true" style={{ fontSize: 15 }}>
              {locale === 'pt-BR' ? '🇧🇷' : '🇩🇪'}
            </span>
            {locale === 'pt-BR' ? 'PT' : 'DE'}
            <span aria-hidden="true" style={{ fontSize: 10 }}>
              ▾
            </span>
          </button>
          {langOpen ? (
            <div className="pp-lang-menu" data-lang-menu="1" role="listbox">
              {options.map((option) => {
                const active = !option.soon && option.locale === locale;
                return (
                  <button
                    key={option.code}
                    type="button"
                    role="option"
                    data-lang-option={option.code}
                    aria-selected={active}
                    aria-disabled={option.soon}
                    className={option.soon ? 'pp-lang-option is-soon' : active ? 'pp-lang-option is-active' : 'pp-lang-option'}
                    onClick={() => {
                      if (option.soon) {
                        onSoon();
                        return;
                      }
                      if (option.locale) {
                        onLocale(option.locale);
                      }
                      setLangOpen(false);
                    }}
                  >
                    <span aria-hidden="true" style={{ fontSize: 16 }}>
                      {option.flag}
                    </span>
                    <span style={{ flex: 1 }}>{option.label}</span>
                    {active ? <span style={{ color: '#D8F028' }}>✓</span> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className={menuOpen ? 'pp-menu-btn is-open' : 'pp-menu-btn'}
          aria-label={menuOpen ? copy.closeMenu : copy.openMenu}
          aria-expanded={menuOpen}
          onClick={onToggleMenu}
        >
          {menuOpen ? '✕' : '☰'}
        </button>
      </div>
    </header>
  );
}
