import { useEffect, useRef, useState } from 'react';
import { LANGUAGE_OPTIONS, languageOption, type CopyBundle, type Locale } from '../i18n.ts';
import { FlagIcon } from './FlagIcon.tsx';
import { ParahybaLogo } from './Logo.tsx';
import { LiveSyncIndicator } from './LiveSyncIndicator.tsx';
import type { LiveSyncStatus } from '../lib/liveSync.ts';

interface HeaderProps {
  copy: CopyBundle;
  locale: Locale;
  title: string;
  info: string | null;
  menuOpen: boolean;
  tv?: boolean;
  /** Badge text shown next to the title for a private test tournament (e.g. `Test` / `Teste`). */
  testBadge?: string | null;
  /** Live-sync status shown in the header actions (TV mode). Omit or pass `idle` to hide it. */
  liveSyncStatus?: LiveSyncStatus;
  onLocale: (locale: Locale) => void;
  onToggleMenu: () => void;
}

export function Header({
  copy,
  locale,
  title,
  info,
  menuOpen,
  tv = false,
  testBadge = null,
  liveSyncStatus = 'idle',
  onLocale,
  onToggleMenu,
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
      </div>
      <div className="pp-header-actions">
        {tv && liveSyncStatus !== 'idle' ? (
          <span className="pp-header-live-sync" data-header-live-sync="1">
            <LiveSyncIndicator copy={copy} status={liveSyncStatus} />
          </span>
        ) : null}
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
            <FlagIcon locale={locale} />
            {languageOption(locale).short}
            <span aria-hidden="true" style={{ fontSize: 10 }}>
              ▾
            </span>
          </button>
          {langOpen ? (
            <div className="pp-lang-menu" data-lang-menu="1" role="listbox">
              {LANGUAGE_OPTIONS.map((option) => {
                const active = option.locale === locale;
                return (
                  <button
                    key={option.locale}
                    type="button"
                    role="option"
                    lang={option.locale}
                    data-lang-option={option.locale === 'pt-BR' ? 'pt' : option.locale}
                    aria-selected={active}
                    className={active ? 'pp-lang-option is-active' : 'pp-lang-option'}
                    onClick={() => {
                      onLocale(option.locale);
                      setLangOpen(false);
                    }}
                  >
                    <FlagIcon locale={option.locale} />
                    <span style={{ flex: 1 }}>
                      {option.short} · {option.nativeName}
                    </span>
                    {active ? (
                      <span aria-hidden="true" style={{ color: '#D8F028' }}>
                        ✓
                      </span>
                    ) : null}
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
