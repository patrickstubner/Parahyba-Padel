const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local calendar date as `YYYY-MM-DD` (not UTC). */
export function localIsoDate(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * True when the local calendar day of `now` is strictly after `tournamentDate`
 * (`YYYY-MM-DD`), i.e. starting the day after the tournament.
 * Returns false when `tournamentDate` is empty or not a valid calendar date.
 */
export function isAfterTournamentDate(tournamentDate: string, now: Date = new Date()): boolean {
  if (typeof tournamentDate !== 'string') {
    return false;
  }
  const match = ISO_DATE.exec(tournamentDate.trim());
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return false;
  }
  if (Number.isNaN(now.getTime())) {
    return false;
  }
  return localIsoDate(now) > `${match[1]}-${match[2]}-${match[3]}`;
}
