import { useState } from 'react';
import './App.css';
import { APP_VERSION, COPY, isSupportedLocale, type Locale } from './i18n.ts';

export function App() {
  const [locale, setLocale] = useState<Locale>('pt-BR');
  const copy = COPY[locale];

  return (
    <div className="pp-shell">
      <header className="pp-header">
        <div className="pp-brand">
          <img
            src="/icons/icon-192.png"
            alt="Parahyba Padel"
            className="pp-logo"
            width={44}
            height={44}
          />
          <div>
            <strong>{copy.heading}</strong>
            <p className="pp-tagline">{copy.tagline}</p>
          </div>
        </div>

        <label>
          <span className="sr-only" hidden>
            {copy.languageLabel}
          </span>
          <select
            aria-label={copy.languageLabel}
            className="pp-lang-select"
            value={locale}
            onChange={(event) => {
              const next = event.target.value;
              if (isSupportedLocale(next)) {
                setLocale(next);
              }
            }}
          >
            <option value="pt-BR">PT-BR</option>
            <option value="de">DE</option>
          </select>
        </label>
      </header>

      <main className="pp-card">
        <span className="pp-badge">{copy.badge}</span>
        <h1 className="pp-title">{copy.heading}</h1>
        <p className="pp-summary">{copy.summary}</p>
        <h2 className="pp-subtitle">{copy.nextStepsTitle}</h2>
        <ul className="pp-list">
          {copy.nextSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
      </main>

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
