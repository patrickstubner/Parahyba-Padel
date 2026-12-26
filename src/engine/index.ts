export { createTournament, generateRound, generateAllGroupRounds, applyScore, addLateJoiner, switchAmericanoVariant, switchMexicanoOption, setCourtClosed, finishTournament, reopenTournament, canRecalculateCurrentRound, recalculateCurrentRound, moveMatchCourt, computeStandings, computeTeamStandings, mergeGroups, renameGroup } from './engine.ts';
export { validateTournamentInput, eligiblePlayers, openCourts } from './validation.ts';
export { validateScorePair, validateTargetValue, isPlayedMatch, drawsPossible } from './scoring.ts';
export { createRng, shuffle } from './rng.ts';
export { byeCompensationPoints, isMexicanoAlgoInput, normalizeMexicanoOption, pairingModeFor } from './options.ts';
export { teamAmericanoMeta, planTeamAmericano, planIndividualAmericano, planMixedAmericano } from './americano.ts';
export { planMexicano, planRankedMexicano, planRandomMexicano, planSuper8 } from './mexicano.ts';
export { allocateCourts, assignCourtsByPriority, assignRankedCourts, priorityOrder } from './courts.ts';
export { suggestedMergedName } from './groups.ts';
export type { EngineError, EngineErrorCode, Result } from './errors.ts';
export type {
  AmericanoVariant,
  Court,
  CourtPlan,
  GenerateRoundOptions,
  GeneratedRound,
  Group,
  Match,
  MexicanoAlgoInput,
  MexicanoOption,
  MixedPool,
  PairingMode,
  Player,
  ScoreMode,
  ScoreUnit,
  StandingRow,
  TeamStandingRow,
  TournamentConfig,
  TournamentFormat,
  TournamentInput,
  TournamentState,
  TournamentStatus,
} from './types.ts';
export {
  DEFAULT_SEED,
  DEFAULT_TARGET,
  GROUP_NAME_SEPARATOR,
  MAX_COURTS,
  MAX_TARGET,
  MIN_PLAYERS,
  MIN_TARGET,
  OPEN_GROUP_KEY,
  SUPER8_PLAYER_COUNT,
} from './types.ts';
