import { useMemo, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import type { OverviewStatus, OverviewTournament } from '../state/tournamentCatalog.ts';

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
  const [filter, setFilter] = useState<'all' | 'club' | 'test'>('all');
  const [pendingDelete, setPendingDelete] = useState<OverviewTournament | null>(null);

  const visible = useMemo(() => {
    return tournaments.filter((item) => {
      if (!isSuperAdmin && item.isTest) {
        return false;
      }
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
        {isSuperAdmin ? (
          <div className="pp-overview-toolbar">
            <button
              type="button"
              className={testMode ? 'pp-pill is-active' : 'pp-pill'}
              data-overview-test-mode="1"
              onClick={() => onTestMode(!testMode)}
            >
              {testMode ? copy.overviewTestModeOn : copy.overviewTestModeOff}
            </button>
            <button type="button" className={filter === 'all' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => setFilter('all')}>
              {copy.overviewFilterAll}
            </button>
            <button type="button" className={filter === 'club' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => setFilter('club')}>
              {copy.overviewFilterClub}
            </button>
            <button type="button" className={filter === 'test' ? 'pp-pill is-active' : 'pp-pill'} onClick={() => setFilter('test')}>
              {copy.overviewFilterTest}
            </button>
          </div>
        ) : null}
      </section>

      {visible.length === 0 ? (
        <section className="pp-subtle">
          <p className="pp-hint">{copy.overviewEmpty}</p>
        </section>
      ) : null}

      {visible.map((tournament) => (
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
            <div>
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
      ))}
    </div>
  );
}
