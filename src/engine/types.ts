import type { GroupColorId } from '../lib/groupColors.ts';

export type TournamentFormat = 'americano' | 'mexicano';
export type AmericanoVariant = 'team' | 'individual' | 'mixed';
export type AmericanoFinalsMode =
  | 'final_only'
  | 'all_placements'
  | 'semifinals_final'
  | 'quarterfinals_final'
  | 'round_of_16_final'
  | 'round_of_32_final';
export type KnockoutStage =
  | 'round_of_32'
  | 'round_of_16'
  | 'quarterfinal'
  | 'semifinal'
  | 'third_place'
  | 'final'
  | 'placement';

export interface GroupFinalsConfig {
  enabled: boolean;
  mode: AmericanoFinalsMode;
}
export type ScoreUnit = 'games' | 'points';
export type ScoreMode = 'total' | 'target';
export type MatchStatus = 'scheduled' | 'live' | 'done';
export type MixedPool = 'A' | 'B';
export type GroupGenderCategory = 'all' | 'men' | 'women' | 'mixed';
export type PlayerGender = 'male' | 'female';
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
  | 'super8'
  | 'super_mexicano'
  | 'team';

export type MexicanoAlgoInput =
  | MexicanoOption
  | 'classic'
  | 'rotation'
  | 'swiss'
  | 'rei'
  | 'team_mexicano'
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
  | 'mexicano_super_mexicano'
  | 'mexicano_team'
  | 'mexicano_elo';

export interface Player {
  id: string;
  name: string;
  groupId: string | null;
  active: boolean;
  joinedFromRound: number;
  /** Optional player gender; relevant only in gendered groups (men, women, mixed). */
  gender?: PlayerGender;
}

export interface Group {
  id: string;
  name: string;
  /** Optional palette id of the group color (see src/lib/groupColors.ts). Missing on older tournaments. */
  color?: GroupColorId;
  /** Optional gender category ('all' | 'men' | 'women' | 'mixed'). Missing defaults to 'all'. */
  genderCategory?: GroupGenderCategory;
}

export interface Court {
  number: number;
  name: string;
  closed: boolean;
  /** Lower number = higher priority. Defaults to `number`. */
  priority: number;
}

/** One scheduled calendar day of a single- or multi-day tournament. */
export interface TournamentDay {
  /** 1-based day number (Day 1, Day 2, ...). */
  dayNumber: number;
  /** Local calendar date YYYY-MM-DD. */
  date: string;
  /** Local start time HH:MM. */
  startTime: string;
  /** Optional local end time HH:MM (empty string when open-ended). */
  endTime: string;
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
  /** Present on Americano knockout/placement matches. */
  stage?: KnockoutStage;
  /** For placement matches (e.g. 5th/6th), the higher rank contested (e.g. 5). */
  placementRank?: number;
  /**
   * True when the organizer annulled the match. A voided match keeps its recorded
   * score but is excluded from standings, compensation and pairing history.
   * Missing or false means the match counts normally (backward compatible).
   */
  voided?: boolean;
  /**
   * Live completion order: sequence number assigned when the match became settled
   * (scored or voided). Used to enforce rest between matches of a person who plays
   * in several groups. Missing on older tournaments and on unsettled matches.
   */
  finishSeq?: number;
}

export interface CourtPlan {
  teamA: [string, string];
  teamB: [string, string];
  stage?: KnockoutStage;
  placementRank?: number;
}

export interface StandingRow {
  rank: number;
  playerId: string;
  name: string;
  groupId: string | null;
  points: number;
  realPoints: number;
  /** Extra points awarded for top-court wins in Super Mexicano (0 in other modes). */
  bonus: number;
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
  /** Optional Americano final rounds (off by default). */
  finalsEnabled?: boolean;
  /** Selected Americano knockout/placement format when finalsEnabled is true. */
  finalsMode?: AmericanoFinalsMode;
  /** Optional per-group Americano finals configuration, keyed by group id. */
  groupFinals?: Record<string, GroupFinalsConfig>;
  mexicanoOption: MexicanoOption;
  /** Prototype extra: Elo pairing, kept for Issue #5 UI parity. */
  useElo: boolean;
  scoreUnit: ScoreUnit;
  scoreMode: ScoreMode;
  targetValue: number;
  maxRounds: number | null;
  seed: number;
}

/** Persisted organizer override for one Americano group-phase game (issue #154, phase 2). */
export interface AmericanoScheduleOverride {
  /** Stable match id from the un-overridden Americano schedule. */
  matchId: string;
  /** Group id of the match (null for open tournaments). */
  groupId: string | null;
  /** Overridden target time slot (1-based round number). */
  roundNumber: number;
  /** Overridden target court number (1-based). */
  courtNumber: number;
  teamA: [string, string];
  teamB: [string, string];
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
  /**
   * Groups whose current round is completely finished and explicitly closed by the
   * organizer while waiting for a free court to start `groupRounds[id] + 1`.
   */
  waitingGroups?: string[];
  courtPriorities: Record<string, number[]>;
  mixedPools: Record<string, MixedPool>;
  /** Optional persisted Americano game moves (issue #154, phase 2). */
  scheduleOverrides?: AmericanoScheduleOverride[];
}

export interface TournamentInput {
  format: TournamentFormat;
  americanoVariant?: AmericanoVariant;
  finalsEnabled?: boolean;
  finalsMode?: AmericanoFinalsMode;
  groupFinals?: Record<string, GroupFinalsConfig>;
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
  /**
   * Persons already scheduled in the round that is being regenerated (move, presence change,
   * recalculation). For them only the clash rule is checked, not the rest rule.
   */
  multiGroupRestExempt?: readonly string[];
  /**
   * Organizer override ("Start anyway"): skips the rest rule for this generation.
   * It never skips the clash rule.
   */
  allowMultiGroupRestOverride?: boolean;
  /** Internal flag used by schedule projection to compute canonical base pairings before overrides. */
  ignoreScheduleOverrides?: boolean;
}

export interface GeneratedRound {
  groupId: string | null;
  roundNumber: number;
  pairingMode: PairingMode;
  matches: Match[];
  byes: string[];
}

export interface PlayerScheduledRound {
  roundNumber: number;
  groupId: string | null;
  bye: boolean;
  courtNumber: number | null;
  partnerId: string | null;
  opponentIds: [string, string] | null;
}

export const AMERICANO_FINALS_MODES: readonly AmericanoFinalsMode[] = [
  'final_only',
  'all_placements',
  'semifinals_final',
  'quarterfinals_final',
  'round_of_16_final',
  'round_of_32_final',
];

export const SUPER8_PLAYER_COUNT = 8;
export const MIN_PLAYERS = 4;
export const MIN_TARGET = 1;
export const MAX_TARGET = 99;
export const DEFAULT_TARGET = 6;
export const DEFAULT_SEED = 1;
export const MAX_COURTS = 8;
export const OPEN_GROUP_KEY = '';
export const GROUP_NAME_SEPARATOR = ' / ';
