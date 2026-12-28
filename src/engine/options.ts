import type { AmericanoVariant, MexicanoAlgoInput, MexicanoOption, PairingMode, TournamentFormat } from './types.ts';

const MEXICANO_ALIASES = new Map<string, MexicanoOption>([
  ['ranked', 'ranked'],
  ['classic', 'ranked'],
  ['random', 'random'],
  ['rematch_avoidance', 'rematch_avoidance'],
  ['rotation', 'rematch_avoidance'],
  ['balanced', 'balanced'],
  ['swiss', 'balanced'],
  ['court_priority', 'court_priority'],
  ['rei', 'court_priority'],
  ['super8', 'super8'],
  ['super_mexicano', 'super_mexicano'],
  ['supermexicano', 'super_mexicano'],
]);

export function normalizeMexicanoOption(value: unknown): MexicanoOption | null {
  if (typeof value !== 'string') {
    return null;
  }
  return MEXICANO_ALIASES.get(value) ?? null;
}

export function isEloAlgo(value: unknown): boolean {
  return value === 'elo';
}

export function isMexicanoAlgoInput(value: unknown): value is MexicanoAlgoInput {
  return typeof value === 'string' && (MEXICANO_ALIASES.has(value) || value === 'elo');
}

export function pairingModeFor(
  format: TournamentFormat,
  americanoVariant: AmericanoVariant,
  mexicanoOption: MexicanoOption,
  random: boolean,
  useElo: boolean,
): PairingMode {
  if (format === 'americano') {
    if (americanoVariant === 'individual') return 'americano_individual';
    if (americanoVariant === 'mixed') return 'americano_mixed';
    return 'americano_team';
  }
  if (random || mexicanoOption === 'random') return 'mexicano_random';
  if (useElo) return 'mexicano_elo';
  if (mexicanoOption === 'rematch_avoidance') return 'mexicano_rematch_avoidance';
  if (mexicanoOption === 'balanced') return 'mexicano_balanced';
  if (mexicanoOption === 'court_priority') return 'mexicano_court_priority';
  if (mexicanoOption === 'super8') return 'mexicano_super8';
  if (mexicanoOption === 'super_mexicano') return 'mexicano_super_mexicano';
  return 'mexicano_ranked';
}

export function byeCompensationPoints(format: TournamentFormat, targetValue: number): number {
  return format === 'mexicano' ? Math.floor(targetValue / 2) : 0;
}
