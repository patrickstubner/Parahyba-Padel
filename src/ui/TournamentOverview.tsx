import { useMemo, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { spectatorPath } from '../lib/appRoute.ts';
import { withTestKeyFragment } from '../lib/privateTestKey.ts';
import type { OverviewStatus, OverviewTournament } from '../state/tournamentCatalog.ts';
import { GroupBadge } from './GroupBadge.tsx';

interface TournamentOverviewProps {
  copy: CopyBundle;
  tournaments: OverviewTournament[];
  isSuperAdmin: boolean;
  testMode: boolean;
  onTestMode: (value: boolean) => void;
  onOpen: (tournament: OverviewTournament) => void;
  onCreate: () => void;
  onCreateTest: () => void;
  onDelete: (tournament: OverviewTournament) => void;
}

function statusLabel(copy: CopyBundle, status: OverviewStatus): string {
  if (status === 'live') return copy.statusLive;
  if (status === 'completed') return copy.statusCompleted;
  if (status === 'archived') return copy.statusArchived;
  return copy.statusDraft;
}

function formatDate(iso: string): string {
  const parts = iso.slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : iso;
}

function isFinishedStatus(status: OverviewStatus): boolean {
  return status === 'completed' || status === 'archived';
}

export function TournamentOverview({
  copy,
  tournaments,
  isSuperAdmin,
  testMode,
  onTestMode,
  onOpen,
  onCreate,
  onCreateTest,
  onDelete,
}: TournamentOverviewProps) {
  const [filter, setFilter] = useState<'all' | 'winners' | 'club' | 'test'>('all');
  const [pendingDelete, setPendingDelete] = useState<OverviewTournament | null>(null);

  const hasFinished = useMemo(
    () =>
      tournaments.some((item) => {
        if (!isSuperAdmin && item.isTest) return false;
        return isFinishedStatus(item.status);
      }),
    [isSuperAdmin, tournaments],
  );

  const visible = useMemo(() => {
    return tournaments.filter((item) => {
      if (!isSuperAdmin && item.isTest) {
        return false;
      }
      if (filter === 'winners') return isFinishedStatus(item.status);
      if (filter === 'club') return !item.isTest;
      if (filter === 'test') return item.isTest;
      return true;
    });
  }, [filter, isSuperAdmin, tournaments]);

  return (
    <div data-tournament-overview="1">
      <section className="pp-card">
        <div className="pp-overview-head">
          <div>
            <div className="pp-section-title pp-overview-title">{isSuperAdmin ? copy.overviewAllTitle : copy.overviewTitle}</div>
            {isSuperAdmin ? <div className="pp-hint">{copy.overviewTestHint}</div> : null}
          </div>
          <div className="pp-overview-actions">
            <button type="button" className="pp-btn" data-overview-create="1" onClick={onCreate}>
              {copy.overviewCreate}
            </button>
            {isSuperAdmin ? (
              <button type="button" className="pp-btn" data-overview-create-test="1" onClick={onCreateTest}>
                {copy.overviewCreateTest}
              </button>
            ) : null}
          </div>
        </div>
        {isSuperAdmin || hasFinished ? (
          <div className="pp-overview-toolbar">
            {isSuperAdmin ? (
              <button
                type="button"
                className={testMode ? 'pp-pill is-active' : 'pp-pill'}
                data-overview-test-mode="1"
                onClick={() => onTestMode(!testMode)}
              >
                {testMode ? copy.overviewTestModeOn : copy.overviewTestModeOff}
              </button>
            ) : null}
            <button type="button" className={filter === 'all' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => setFilter('all')}>
              {copy.overviewFilterAll}
            </button>
            {hasFinished ? (
              <button
                type="button"
                className={filter === 'winners' ? 'pp-pill is-active' : 'pp-pill'}
                data-overview-filter-winners="1"
                onClick={() => setFilter('winners')}
              >
                {'🏆 ' + copy.overviewFilterWinners}
              </button>
            ) : null}
            {isSuperAdmin ? (
              <>
                <button type="button" className={filter === 'club' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => setFilter('club')}>
                  {copy.overviewFilterClub}
                </button>
                <button type="button" className={filter === 'test' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => setFilter('test')}>
                  {copy.overviewFilterTest}
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </section>

      {visible.length === 0 ? (
        <section className="pp-subtle">
          <p className="pp-hint">{copy.overviewEmpty}</p>
        </section>
      ) : null}

      {visible.map((tournament) => {
        const finished = isFinishedStatus(tournament.status);
        const podium = finished && tournament.podium && tournament.podium.length > 0 ? tournament.podium : null;
        const resultHref =
          finished && tournament.slug && tournament.slug !== 'torneio'
            ? withTestKeyFragment(
                spectatorPath(tournament.slug),
                tournament.isPrivateTest ? (tournament.privateViewKey ?? null) : null,
              )
            : null;
        return (
          <article
            key={tournament.id}
            className={
              tournament.isPrivateTest
                ? 'pp-subtle pp-overview-item is-test is-private-test'
                : tournament.isTest
                  ? 'pp-subtle pp-overview-item is-test'
                  : 'pp-subtle pp-overview-item'
            }
            data-overview-item={tournament.id}
          >
            <div className="pp-overview-row">
              <div className="pp-overview-info">
                <div className="pp-overview-name">
                  <strong>{tournament.title}</strong>
                  {tournament.isPrivateTest ? (
                    <span className="pp-test-badge is-private-test" data-private-test-badge="1">
                      {copy.privateTestBadge}
                    </span>
                  ) : tournament.isTest ? (
                    <span className="pp-test-badge">{copy.testBadge}</span>
                  ) : null}
                  <span className={tournament.status === 'live' ? 'pp-status-badge is-live' : 'pp-status-badge'}>
                    {statusLabel(copy, tournament.status)}
                  </span>
                </div>
                <div className="pp-hint">
                  {formatDate(tournament.eventDate)} · {tournament.format === 'mexicano' ? 'Mexicano' : 'Americano'} · {tournament.playerCount}{' '}
                  {copy.overviewPlayers}
                  {tournament.groupCount > 0 ? ` · ${tournament.groupCount} ${copy.overviewGroups}` : ''}
                </div>
              </div>
              <div className="pp-overview-actions">
                <button type="button" className="pp-pill is-active" data-overview-open={tournament.id} onClick={() => onOpen(tournament)}>
                  {isSuperAdmin ? copy.overviewOpenEdit : tournament.status === 'live' ? copy.overviewOpen : copy.overviewViewResults}
                </button>
                {resultHref ? (
                  <a
                    className="pp-pill pp-overview-result-link"
                    href={resultHref}
                    data-overview-result-link={tournament.id}
                  >
                    {'↗ ' + copy.overviewPublicLink}
                  </a>
                ) : null}
                <button
                  type="button"
                  className="pp-pill pp-pill-danger"
                  data-overview-delete={tournament.id}
                  onClick={() => setPendingDelete(tournament)}
                >
                  {copy.overviewDelete}
                </button>
              </div>
            </div>
            {podium ? (
              <div className="pp-overview-podium" data-overview-podium={tournament.id}>
                {podium.map((entry, entryIndex) => (
                  <div
                    key={entry.groupId ?? `open-${entryIndex}`}
                    className="pp-overview-podium-row"
                    data-overview-podium-group={entry.groupId ?? 'open'}
                  >
                    {entry.groupName ? (
                      <GroupBadge copy={copy} name={entry.groupName} genderCategory={entry.genderCategory} color={entry.groupColor ?? null} />
                    ) : null}
                    <div className="pp-overview-podium-places">
                      {entry.places.map((name, placeIndex) => (
                        <span
                          key={`${placeIndex}-${name}`}
                          className={placeIndex === 0 ? 'pp-overview-place is-first' : 'pp-overview-place'}
                          data-overview-place={placeIndex + 1}
                        >
                          {placeIndex === 0 ? '🏆 1º ' : `${placeIndex + 1}º `}
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
            {pendingDelete?.id === tournament.id ? (
              <div className="pp-overview-confirm" data-overview-confirm={tournament.id}>
                <p>{copy.overviewDeleteConfirm.replace('{title}', tournament.title)}</p>
                <div className="pp-overview-actions">
                  <button
                    type="button"
                    className="pp-pill pp-pill-danger"
                    data-overview-delete-yes={tournament.id}
                    onClick={() => {
                      onDelete(tournament);
                      setPendingDelete(null);
                    }}
                  >
                    {copy.overviewDeleteYes}
                  </button>
                  <button type="button" className="pp-pill" data-overview-delete-no={tournament.id} onClick={() => setPendingDelete(null)}>
                    {copy.overviewDeleteNo}
                  </button>
                </div>
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
