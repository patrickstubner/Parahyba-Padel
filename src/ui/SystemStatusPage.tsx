import { useEffect, useMemo, useState } from 'react';
import type { CopyBundle, Locale } from '../i18n.ts';
import {
  ACTION_LINKS,
  formatBytes,
  formatCount,
  formatPercent,
  getLocalDailyResetLabel,
  safeHttpsActionUrl,
  usageLevel,
  usagePercent,
  type UsageLevel,
} from '../lib/freeTier.ts';
import { loadSystemStatus, type SystemStatusSnapshot } from '../lib/systemStatus.ts';

interface SystemStatusPageProps {
  copy: CopyBundle;
  locale: Locale;
  onBack: () => void;
  onManagePhotos?: () => void;
}

interface SysAction {
  key: string;
  label: string;
  href: string;
}

interface SysRow {
  key: string;
  label: string;
  stand: string;
  limit: string;
  pct: number | null;
}

interface SysCard {
  key: string;
  title: string;
  rows: SysRow[];
  reset: string;
  note: string;
  hint: string;
  actions: SysAction[];
}

function levelName(level: UsageLevel, copy: CopyBundle): string {
  if (level === 'green') {
    return copy.sysLevelGreen;
  }
  if (level === 'orange') {
    return copy.sysLevelOrange;
  }
  return copy.sysLevelRed;
}

function formatStandCount(value: number | null, suffix: string, locale: Locale, unknown: string): string {
  if (value === null) {
    return unknown;
  }
  return `${formatCount(value, locale)}${suffix}`;
}

function buildCards(copy: CopyBundle, locale: Locale, snapshot: SystemStatusSnapshot, resetLabel: string): SysCard[] {
  const unknown = copy.sysNotMeasured;
  const d1SizePct = usagePercent(snapshot.usage.d1Bytes, snapshot.limits.d1Bytes);
  const readsPct = usagePercent(snapshot.usage.d1ReadsToday, snapshot.limits.d1ReadsPerDay);
  const writesPct = usagePercent(snapshot.usage.d1WritesToday, snapshot.limits.d1WritesPerDay);
  const reqPct = usagePercent(snapshot.usage.workerRequestsToday, snapshot.limits.workerRequestsPerDay);
  const cloudPct = usagePercent(snapshot.usage.cloudinaryCredits, snapshot.limits.cloudinaryCreditsPer30Days);
  const localPct = usagePercent(snapshot.usage.localStorageBytes, 5 * 1024 * 1024);

  const cards: SysCard[] = [];

  if (snapshot.source === 'local') {
    cards.push({
      key: 'local-storage',
      title: copy.sysLocalTitle,
      rows: [
        {
          key: 'local',
          label: copy.sysLocalLabel,
          stand: snapshot.usage.localStorageBytes === null ? unknown : formatBytes(snapshot.usage.localStorageBytes, locale),
          limit: copy.sysLocalLimit,
          pct: localPct,
        },
      ],
      reset: copy.sysLocalReset,
      note: copy.sysLocalNote,
      hint: copy.sysLocalHint,
      actions: [],
    });
  }

  cards.push(
    {
      key: 'd1-storage',
      title: copy.sysD1StorageTitle,
      rows: [
        {
          key: 'size',
          label: copy.sysD1SizeLabel,
          stand: snapshot.usage.d1Bytes === null ? unknown : formatBytes(snapshot.usage.d1Bytes, locale),
          limit: copy.sysD1SizeLimit,
          pct: d1SizePct,
        },
      ],
      reset: copy.sysD1StorageReset,
      note: copy.sysD1StorageNote,
      hint: copy.sysD1StorageHint,
      actions: [{ key: 'd1-storage', label: copy.sysActionD1Storage, href: ACTION_LINKS.d1Limits }],
    },
    {
      key: 'd1-queries',
      title: copy.sysD1QueriesTitle,
      rows: [
        {
          key: 'reads',
          label: 'rowsRead',
          stand: formatStandCount(snapshot.usage.d1ReadsToday, copy.sysReadsSuffix, locale, unknown),
          limit: copy.sysD1ReadsLimit,
          pct: readsPct,
        },
        {
          key: 'writes',
          label: 'rowsWritten',
          stand: formatStandCount(snapshot.usage.d1WritesToday, copy.sysWritesSuffix, locale, unknown),
          limit: copy.sysD1WritesLimit,
          pct: writesPct,
        },
      ],
      reset: resetLabel,
      note: copy.sysD1QueriesNote,
      hint: copy.sysD1QueriesHint,
      actions: [
        { key: 'd1-queries:reads', label: copy.sysActionD1Reads, href: ACTION_LINKS.d1Limits },
        { key: 'd1-queries:writes', label: copy.sysActionD1Writes, href: ACTION_LINKS.d1Limits },
      ],
    },
    {
      key: 'workers',
      title: copy.sysWorkersTitle,
      rows: [
        {
          key: 'req',
          label: 'Requests',
          stand: snapshot.usage.workerRequestsToday === null ? unknown : formatCount(snapshot.usage.workerRequestsToday, locale),
          limit: copy.sysWorkersLimit,
          pct: reqPct,
        },
      ],
      reset: resetLabel,
      note: copy.sysWorkersNote,
      hint: copy.sysWorkersHint,
      actions: [{ key: 'workers', label: copy.sysActionWorkers, href: ACTION_LINKS.workerLimits }],
    },
    {
      key: 'cloudinary',
      title: copy.sysCloudinaryTitle,
      rows: [
        {
          key: 'credits',
          label: 'Credits',
          stand:
            snapshot.usage.cloudinaryCredits === null
              ? unknown
              : `${snapshot.usage.cloudinaryCredits.toFixed(1).replace('.', ',')} Credits`,
          limit: copy.sysCloudinaryLimit,
          pct: cloudPct,
        },
      ],
      reset: copy.sysCloudinaryReset,
      note: copy.sysCloudinaryNote,
      hint: copy.sysCloudinaryHint,
      actions: [{ key: 'cloudinary', label: copy.sysActionPhotos, href: ACTION_LINKS.cloudinaryPricing }],
    },
  );

  return cards;
}

export function SystemStatusPage({ copy, locale, onBack, onManagePhotos }: SystemStatusPageProps) {
  const [snapshot, setSnapshot] = useState<SystemStatusSnapshot | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
    void loadSystemStatus().then((next) => {
      if (!cancelled) {
        setSnapshot(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const resetLabel = useMemo(() => getLocalDailyResetLabel(locale, now), [locale, now]);
  const cards = snapshot ? buildCards(copy, locale, snapshot, resetLabel) : [];

  return (
    <div data-app-page="system" className="pp-app-page">
      <div className="pp-app-back">
        <button type="button" className="pp-pill" data-app-back="1" onClick={onBack}>
          {`← ${copy.sysBack}`}
        </button>
      </div>
      <section className="pp-card" data-sys-page="1" data-sys-source={snapshot?.source ?? 'loading'}>
        <div className="pp-sys-heading">
          <div className="pp-section-title pp-sys-title">{copy.sysPageTitle}</div>
          {snapshot?.source === 'local' ? (
            <span className="pp-sys-badge" data-sys-local-badge="1">
              {copy.sysLocalBadge}
            </span>
          ) : null}
        </div>
        <p className="pp-sys-lead">{copy.sysPageLead}</p>
        <div className="pp-sys-grid">
          {cards.map((card) => {
            const measured = card.rows.map((row) => row.pct).filter((pct): pct is number => pct !== null);
            const worst = measured.length > 0 ? Math.max(...measured) : null;
            const level = usageLevel(worst);
            return (
              <article key={card.key} className={`pp-sys-card is-${level}`} data-sys-card={card.key} data-sys-level={level}>
                <div className="pp-sys-card-head">
                  <div className="pp-sys-card-title">{card.title}</div>
                  <span className={`pp-sys-pill is-${level}`} data-sys-pill={level}>
                    {worst === null ? `● ${copy.sysNotMeasured}` : `● ${levelName(level, copy)} · ${formatPercent(worst)}`}
                  </span>
                </div>
                <div className="pp-sys-rows">
                  {card.rows.map((row) => {
                    const rowLevel = usageLevel(row.pct);
                    return (
                      <div key={row.key} data-sys-row={row.key} data-sys-row-level={rowLevel}>
                        <div className="pp-sys-row-head">
                          <span>{row.label}</span>
                          <span className={`pp-sys-pct is-${rowLevel}`}>{row.pct === null ? '—' : formatPercent(row.pct)}</span>
                        </div>
                        <div className="pp-sys-fields" data-sys-fields="1">
                          <span data-sys-stand="1">
                            <span className="pp-sys-k">{copy.sysStand}</span>
                            {row.stand}
                          </span>
                          <span data-sys-limit="1">
                            <span className="pp-sys-k">{copy.sysLimit}</span>
                            {row.limit}
                          </span>
                        </div>
                        <div className="pp-sys-reset" data-sys-reset="1">
                          <span className="pp-sys-k">{copy.sysReset}</span>
                          {card.reset}
                        </div>
                        <div className="pp-sys-bar">
                          <div
                            className={`pp-sys-bar-fill is-${rowLevel}`}
                            style={{ width: `${Math.min(100, Math.max(2, row.pct ?? 2))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="pp-sys-note">{card.note}</div>
                {level !== 'green' ? (
                  <div className={`pp-sys-hint is-${level}`} data-sys-hint="1">
                    {copy.sysHintPrefix + card.hint}
                  </div>
                ) : null}
                {card.actions.length > 0 ? (
                  <div className="pp-sys-actions">
                    {card.actions.map((action) => {
                      const href = safeHttpsActionUrl(action.href);
                      if (!href) {
                        return null;
                      }
                      return (
                        <a
                          key={action.key}
                          className={level !== 'green' ? 'pp-pill is-active' : 'pp-pill'}
                          data-sys-action={action.key}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {action.label}
                        </a>
                      );
                    })}
                  </div>
                ) : null}
                {card.key === 'cloudinary' && onManagePhotos ? (
                  <div className="pp-sys-actions">
                    <button type="button" className="pp-pill is-active" data-sys-manage-photos="1" onClick={onManagePhotos}>
                      {'🖼️ ' + copy.photoManageNav}
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
        <div className="pp-sys-footer" data-sys-footer="1">
          {copy.sysTrafficLegend}
          <br />
          {copy.sysFooterNote}
        </div>
      </section>
    </div>
  );
}
