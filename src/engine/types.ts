export type TournamentFormat = 'americano' | 'mexicano';
export type AmericanoVariant = 'team' | 'individual' | 'mixed';
export type ScoreUnit = 'games' | 'points';
export type ScoreMode = 'total' | 'target';
export type MatchStatus = 'scheduled' | 'live' | 'done';
export type MixedPool = 'A' | 'B';
export type TournamentStatus = 'draft' | 'live' | 'completed';

/**
 * Six Mexicano pairing options from the product spec.
 * Prototype aliases (`classic`, `rotation`, `swiss`, `rei`) are accepted at the API boundary.
 */
export type MexicanoOption =
  | 'ranked'
  | 'random'
  | 'rematch_avoidance'
  | 'balanced'
  | 'court_priority'
  | 'super8';

export type MexicanoAlgoInput =
  | MexicanoOption
  | 'classic'
  | 'rotation'
  | 'swiss'
  | 'rei'
  | 'elo';

export type PairingMode =
  | 'americano_team'
  | 'americano_individual'
  | 'americano_mixed'
  | 'mexicano_ranked'
  | 'mexicano_random'
  | 'mexicano_rematch_avoidance'
  | 'mexicano_balanced'
  | 'mexicano_court_priority'
  | 'mexicano_super8'
  | 'mexicano_elo';

export interface Player {
  id: string;
  name: string;
  groupId: string | null;
  active: boolean;
  joinedFromRound: number;
}

export interface Group {
  id: string;
  name: string;
}

export interface Court {
  number: number;
  name: string;
  closed: boolean;
  /** Lower number = higher priority. Defaults to `number`. */
  priority: number;
}

export interface Match {
  id: string;
  groupId: string | null;
  roundNumber: number;
  courtNumber: number;
  teamA: [string, string];
  teamB: [string, string];
  scoreA: number | null;
  scoreB: number | null;
  status: MatchStatus;
}

export interface CourtPlan {
  teamA: [string, string];
  teamB: [string, string];
}

export interface StandingRow {
  rank: number;
  playerId: string;
  name: string;
  groupId: string | null;
  points: number;
  realPoints: number;
  diff: number;
  wins: number;
  draws: number;
  losses: number;
  played: number;
  compensation: number;
}

export interface TeamStandingRow extends StandingRow {
  playerIds: [string, string];
}

export interface TournamentConfig {
  format: TournamentFormat;
  americanoVariant: AmericanoVariant;
  mexicanoOption: MexicanoOption;
  /** Prototype extra: Elo pairing, kept for Issue #5 UI parity. */
  useElo: boolean;
  scoreUnit: ScoreUnit;
  scoreMode: ScoreMode;
  targetValue: number;
  maxRounds: number | null;
  seed: number;
}

export interface TournamentState {
  config: TournamentConfig;
  status: TournamentStatus;
  courts: Court[];
  groups: Group[];
  players: Player[];
  matches: Match[];
  /** Independent round counters. Key `''` is the open tournament. */
  groupRounds: Record<string, number>;
  courtPriorities: Record<string, number[]>;
  mixedPools: Record<string, MixedPool>;
}

export interface TournamentInput {
  format: TournamentFormat;
  americanoVariant?: AmericanoVariant;
  mexicanoOption?: MexicanoAlgoInput;
  scoreUnit?: ScoreUnit;
  scoreMode?: ScoreMode;
  targetValue?: number;
  maxRounds?: number | null;
  seed?: number;
  courts?: Array<Partial<Court> & { number?: number }>;
  courtCount?: number;
  groups?: Group[];
  players: Array<Partial<Player> & { id: string; name: string }>;
  courtPriorities?: Record<string, number[]>;
  mixedPools?: Record<string, MixedPool>;
}

export interface GenerateRoundOptions {
  groupId?: string | null;
  random?: boolean;
  mexicanoOption?: MexicanoAlgoInput;
  americanoVariant?: AmericanoVariant;
  rng?: () => number;
  /** Optional cap used when several groups share courts in one generation pass. */
  courtLimit?: number;
}

export interface GeneratedRound {
  groupId: string | null;
  roundNumber: number;
  pairingMode: PairingMode;
  matches: Match[];
  byes: string[];
}

export const SUPER8_PLAYER_COUNT = 8;
export const MIN_PLAYERS = 4;
export const MIN_TARGET = 1;
export const MAX_TARGET = 99;
export const DEFAULT_TARGET = 6;
export const DEFAULT_SEED = 1;
export const MAX_COURTS = 8;
export const OPEN_GROUP_KEY = '';
export const GROUP_NAME_SEPARATOR = ' / ';
