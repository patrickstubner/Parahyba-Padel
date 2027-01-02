export { substitutePlayer, substitutionCandidates, substitutionConflicts, personOf, currentHolderOf, replacedRecordOf } from './substitutePlayer.ts';
export type { SubstituteReplacement, SubstitutePlayerResult, SubstitutionCandidate, SubstitutionSource } from './substitutePlayer.ts';
export { createTournament, generateRound, generateAllGroupRounds, availableCourtsForGroupRound, closeGroupRound, applyScore, addLateJoiner, switchAmericanoVariant, switchMexicanoOption, setCourtClosed, finishTournament, reopenTournament, canRecalculateCurrentRound, recalculateCurrentRound, multiGroupRestOverrideAvailable, moveMatchCourt, voidMatch, restoreMatch, setMatchVoided, rebuildUnplayedFinalRound, computeStandings, computeTeamStandings, mergeGroups, renameGroup } from './engine.ts';
export { computeDayStandings, computeGroupStandings, computeGroupTeamStandings, computeTeamDayStandings, superMexicanoCourtBonus } from './standings.ts';
export { validateTournamentInput, eligiblePlayers, openCourts } from './validation.ts';
export { validateScorePair, validateTargetValue, isPlayedMatch, isVoidedMatch, isSettledMatch, drawsPossible } from './scoring.ts';
export { movePlayerToGroup } from './moveGroup.ts';
export { renamePlayer, MAX_PLAYER_NAME_LENGTH } from './renamePlayer.ts';
export type { RenamePlayerError, RenamePlayerErrorCode, RenamePlayerResult } from './renamePlayer.ts';
export type { MovePlayerOptions, MovePlayerResult } from './moveGroup.ts';
export { createRng, shuffle } from './rng.ts';
export { byeCompensationPoints, isFixedTeamConfig, isMexicanoAlgoInput, normalizeMexicanoOption, pairingModeFor } from './options.ts';
export { teamAmericanoMeta, planTeamAmericano, planIndividualAmericano, planMixedAmericano } from './americano.ts';
export {
  americanoGroupRounds,
  effectiveFinalsMode,
  finalsStatus,
  isAmericanoFinalsMode,
  isDecidedKnockoutMatch,
  isKnockoutMatch,
  loserOf,
  minTeamsForFinalsMode,
  planNextFinalsRound,
  seededPairsForFinals,
  resolveGroupFinalsConfig,
  upcomingAmericanoSchedule,
  winnerOf,
} from './finals.ts';
export type { FinalsStatus, FinalsPlanResult } from './finals.ts';
export {
  computeAmericanoRoundEtas,
  computeMultiDayRoundSchedule,
  estimateEffectiveRoundMinutes,
  estimateInitialRoundMinutes,
  formatEtaTime,
  parseScheduledEndMs,
  parseScheduledStartMs,
  stableMultiDayPlannedRounds,
} from './scheduleEta.ts';
export type {
  AmericanoEtaInput,
  AmericanoEtaResult,
  MultiDayScheduleInput,
  MultiDayScheduleResult,
  RoundCompletedAtMap,
  RoundPaceInput,
  RoundPaceResult,
  RoundScheduleSlot,
} from './scheduleEta.ts';
export {
  estimateMexicanoCatchUp,
  isSubstitutedOut,
  setPlayerPresence,
  temporarilyDisabledPlayers,
} from './lateArrivals.ts';
export type {
  MexicanoCatchUpEstimate,
  MexicanoCatchUpOptions,
  MexicanoCatchUpStatus,
  SetPlayerPresenceResult,
} from './lateArrivals.ts';
export { planMexicano, planRankedMexicano, planRandomMexicano, planSuper8, planTeamMexicano } from './mexicano.ts';
export { allocateCourts, assignCourtsByPriority, assignRankedCourts, priorityOrder } from './courts.ts';
export { suggestedMergedName, setGroupColor as setEngineGroupColor } from './groups.ts';
export type { EngineError, EngineErrorCode, Result } from './errors.ts';
export type {
  AmericanoFinalsMode,
  AmericanoScheduleOverride,
  AmericanoVariant,
  Court,
  CourtPlan,
  GenerateRoundOptions,
  GeneratedRound,
  Group,
  GroupFinalsConfig,
  GroupGenderCategory,
  KnockoutStage,
  Match,
  MexicanoAlgoInput,
  MexicanoOption,
  MixedPool,
  PairingMode,
  Player,
  PlayerGender,
  PlayerScheduledRound,
  ScoreMode,
  ScoreUnit,
  StandingRow,
  TeamStandingRow,
  TournamentConfig,
  TournamentDay,
  TournamentFormat,
  TournamentInput,
  TournamentState,
  TournamentStatus,
} from './types.ts';
export {
  AMERICANO_FINALS_MODES,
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
export {
  GROUP_GENDER_CATEGORIES,
  PLAYER_GENDERS,
  genderOfPerson,
  groupCategoryOf,
  inferGroupGenderCategoryFromName,
  isGenderAllowedInGroup,
  isPersonAllowedInGroup,
  isGroupGenderCategory,
  isMixedGroup,
  isPlayerGender,
  isStrictMixedGroup,
  resolveMixedPools,
  sanitizeGroupGenderCategory,
  sanitizePlayerGender,
  validateGroupGenderMembers,
} from './gender.ts';
export type { GroupGenderValidation } from './gender.ts';
export { linkedPersonRoot, hasMultiGroupPersons, multiGroupBlockForRound, stampFinishSequence, personClashes, personNeedsRest } from './multiGroup.ts';
export type { SubstitutePlayerOptions } from './substitutePlayer.ts';
export {
  applyAmericanoScheduleMove,
  detectScheduleConflicts,
  planAmericanoScheduleMove,
  projectAmericanoSchedule,
  reconcileScheduleOverrides,
} from './americanoSchedule.ts';
export type {
  AmericanoScheduleGame,
  AmericanoScheduleProjection,
  ScheduleConflict,
  ScheduleMovePlan,
  ScheduleMovePlanError,
  ScheduleMoveRequest,
  ScheduleMoveStrategy,
  ShiftedGamePreview,
} from './americanoSchedule.ts';
