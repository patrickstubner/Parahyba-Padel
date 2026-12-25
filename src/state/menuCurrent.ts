export type MenuTournamentStatus = 'open' | 'running' | 'done';
export type MenuCurrentKind = 'open' | 'running' | 'recent';

export interface MenuTournament {
  id: string;
  title: string;
  date: string;
  status: MenuTournamentStatus;
  completedAt?: string;
  format: string;
  isTest?: boolean;
}

export interface MenuCurrentResult {
  tournament: MenuTournament;
  kind: MenuCurrentKind;
}

function menuDayNumber(iso: string): number {
  const [year, month, day] = iso.slice(0, 10).split('-').map((part) => Number.parseInt(part, 10));
  if (!year || !month || !day) {
    return 0;
  }
  return Math.round(Date.UTC(year, month - 1, day) / 86400000);
}

function menuLocalIso(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function menuCompletedIso(tournament: MenuTournament): string {
  return tournament.completedAt || tournament.date;
}

/**
 * Active tournament card at the top of the menu:
 * running tournaments win, then open ones, then a finished tournament
 * stays visible for 7 days after completion.
 */
export function getMenuCurrentTournament(
  tournaments: readonly MenuTournament[],
  now: Date,
): MenuCurrentResult | null {
  const list = tournaments.filter((tournament) => !tournament.isTest);
  const today = menuDayNumber(menuLocalIso(now));
  const byDate = (a: MenuTournament, b: MenuTournament) => a.date.localeCompare(b.date);
  const running = list.filter((tournament) => tournament.status === 'running').sort(byDate);
  if (running[0]) {
    return { tournament: running[0], kind: 'running' };
  }
  const open = list.filter((tournament) => tournament.status === 'open').sort(byDate);
  const done = list
    .filter((tournament) => tournament.status === 'done')
    .sort(
      (a, b) =>
        menuCompletedIso(b).localeCompare(menuCompletedIso(a)) || b.date.localeCompare(a.date),
    );
  if (!done.length) {
    return open[0] ? { tournament: open[0], kind: 'open' } : null;
  }
  const latest = done[0];
  if (!latest) {
    return open[0] ? { tournament: open[0], kind: 'open' } : null;
  }
  const newerOpen = open.filter((tournament) => tournament.date > latest.date);
  if (open[0] && !newerOpen.length) {
    return { tournament: open[0], kind: 'open' };
  }
  const daysSince = today - menuDayNumber(menuCompletedIso(latest));
  const newer = list
    .filter((tournament) => tournament.id !== latest.id && tournament.date > latest.date)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (newer[0]) {
    if (daysSince < 1) {
      return { tournament: latest, kind: 'recent' };
    }
    const next = newer[0];
    if (next.status !== 'done') {
      return { tournament: next, kind: next.status === 'running' ? 'running' : 'open' };
    }
    const daysSinceNext = today - menuDayNumber(menuCompletedIso(next));
    return daysSinceNext < 7 ? { tournament: next, kind: 'recent' } : null;
  }
  return daysSince < 7 ? { tournament: latest, kind: 'recent' } : null;
}
