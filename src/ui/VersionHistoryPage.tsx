import type { CopyBundle, Locale } from '../i18n.ts';
import { APP_VERSION } from '../version.ts';
import { VERSION_HISTORY } from '../lib/versionHistory.ts';

interface VersionHistoryPageProps {
  copy: CopyBundle;
  locale: Locale;
  onBack: () => void;
}

export function VersionHistoryPage({ copy, locale, onBack }: VersionHistoryPageProps) {
  return (
    <div data-app-page="versions" className="pp-app-page">
      <div className="pp-app-back">
        <button type="button" className="pp-pill" data-app-back="1" onClick={onBack}>
          {`← ${copy.versionsBack}`}
        </button>
      </div>
      <section className="pp-card" data-changelog-page="1" role="dialog" aria-label={copy.versionsTitle}>
        <div className="pp-section-title">{copy.versionsPageTitle}</div>
        <p className="pp-sys-lead">
          {copy.versionsCurrentPrefix}
          {APP_VERSION}
        </p>
        <div className="pp-changelog-grid">
          {VERSION_HISTORY.map((entry) => {
            const isFeat = entry.kind === 'feature';
            const items = locale === 'de' ? entry.itemsDe : entry.itemsPt;
            return (
              <article
                key={entry.id}
                className={isFeat ? 'pp-changelog-entry is-feature' : 'pp-changelog-entry is-tech'}
                data-changelog-entry={entry.id}
                data-changelog-kind={entry.kind}
              >
                <div className="pp-changelog-head">
                  <div className="pp-changelog-meta">
                    <span className="pp-changelog-version">{`v${entry.version}`}</span>
                    <span className={isFeat ? 'pp-changelog-kind is-feature' : 'pp-changelog-kind is-tech'}>
                      {isFeat ? copy.versionsKindFeature : copy.versionsKindTech}
                    </span>
                  </div>
                  <span className="pp-changelog-date">{entry.date}</span>
                </div>
                <div className={isFeat ? 'pp-changelog-title is-feature' : 'pp-changelog-title is-tech'}>
                  {locale === 'de' ? entry.titleDe : entry.titlePt}
                </div>
                {isFeat ? (
                  <div className="pp-changelog-items">
                    {items.map((item) => (
                      <div key={item}>{`• ${item}`}</div>
                    ))}
                  </div>
                ) : (
                  <div className="pp-changelog-tech">{items[0]}</div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
