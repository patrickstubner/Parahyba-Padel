const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function isValidEngineId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

export function isNonEmptyName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 80;
}

export function compareIds(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function matchId(groupId: string | null, roundNumber: number, courtNumber: number): string {
  const group = groupId ?? 'open';
  return `${group}-r${roundNumber}-c${courtNumber}`;
}
