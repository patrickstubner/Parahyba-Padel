import type { AmericanoVariant, MexicanoAlgoInput, MexicanoOption, PairingMode, TournamentConfig, TournamentFormat } from './types.ts';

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
  ['team', 'team'],
  ['team_mexicano', 'team'],
  ['teammexicano', 'team'],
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

/** True when fixed 2-player teams are the ranking and pairing unit (Team Americano or Team Mexicano). */
export function isFixedTeamConfig(
  config: Pick<TournamentConfig, 'format' | 'americanoVariant' | 'mexicanoOption' | 'useElo'>,
): boolean {
  if (config.format === 'americano') {
    return config.americanoVariant === 'team';
  }
  return config.mexicanoOption === 'team' && !config.useElo;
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
  // Keep mexicano_team even on random rounds so snapshots and TV/spectator views stay in team mode.
  if (mexicanoOption === 'team' && !useElo) return 'mexicano_team';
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
