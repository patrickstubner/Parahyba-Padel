import type { CopyBundle } from '../i18n.ts';
import { computeStandings, computeTeamStandings } from '../engine/index.ts';
import { drawsPossible } from '../engine/scoring.ts';
import type { StandingRow, TournamentState } from '../engine/types.ts';

interface StandingsTableProps {
  copy: CopyBundle;
  state: TournamentState;
  groupId?: string | null;
}

function rowsFor(state: TournamentState, groupId?: string | null): StandingRow[] {
  if (state.config.format === 'americano' && state.config.americanoVariant === 'team') {
    return computeTeamStandings(state, groupId);
  }
  return computeStandings(state, groupId);
}

export function StandingsTable({ copy, state, groupId }: StandingsTableProps) {
  const grouped = state.groups.length > 0;
  const groups = grouped
    ? groupId
      ? state.groups.filter((group) => group.id === groupId)
      : state.groups
    : [{ id: '', name: '' }];
  const showDraw =
    drawsPossible(state.config.scoreMode, state.config.targetValue) ||
    state.matches.some((match) => match.scoreA !== null && match.scoreA === match.scoreB && match.scoreA > 0);
  const teamMode = state.config.format === 'americano' && state.config.americanoVariant === 'team';
  const unit = state.config.scoreUnit === 'points' ? copy.points : copy.gamesUnit;
  const anyCompensation = groups.some((group) =>
    rowsFor(state, grouped ? group.id : undefined).some((row) => row.compensation > 0),
  );

  return (
    <section className="pp-card pp-stand" data-standings="1">
      <h2 className="pp-section-title">{copy.standingsTitle}</h2>
      {groups.map((group) => {
        const rows = rowsFor(state, grouped ? group.id : undefined);
        return (
          <div key={group.id || 'open'} className="pp-stand-block">
            {grouped ? <h3 className="pp-group-title">{group.name}</h3> : null}
            <div className="pp-table-wrap">
              <table className="pp-table">
                <thead>
                  <tr>
                    <th>{copy.rank}</th>
                    <th>{teamMode ? copy.team : copy.player}</th>
                    <th className="pp-num">{unit}</th>
                    <th className="pp-num">{copy.diff}</th>
                    <th className="pp-num" title={copy.wins} aria-label={copy.wins}>
                      {copy.winsShort}
                    </th>
                    {showDraw ? (
                      <th className="pp-num" title={copy.draws} aria-label={copy.draws}>
                        {copy.drawsShort}
                      </th>
                    ) : null}
                    <th className="pp-num" title={copy.losses} aria-label={copy.losses}>
                      {copy.lossesShort}
                    </th>
                    <th className="pp-num" data-col-played="1" title={copy.played} aria-label={copy.played}>
                      {copy.playedShort}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.playerId} className={row.rank <= 3 ? 'pp-top-row' : undefined}>
                      <td>{row.rank}.</td>
                      <td className="pp-ellipsis">{row.name}</td>
                      <td className="pp-num">
                        {row.points}
                        {row.compensation > 0 ? (
                          <span className="pp-comp" data-comp={row.compensation}>
                            {' '}
                            (+{row.compensation})
                          </span>
                        ) : null}
                      </td>
                      <td className="pp-num">{row.diff > 0 ? `+${row.diff}` : row.diff}</td>
                      <td className="pp-num">{row.wins}</td>
                      {showDraw ? <td className="pp-num">{row.draws}</td> : null}
                      <td className="pp-num">{row.losses}</td>
                      <td className="pp-num" data-cell-played="1">
                        {row.played}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      {anyCompensation ? <p className="pp-hint">{copy.compensationLegend}</p> : null}
    </section>
  );
}
