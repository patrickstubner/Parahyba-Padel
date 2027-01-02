export type EngineErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_PLAYER_COUNT'
  | 'SUPER8_REQUIRES_EIGHT'
  | 'DUPLICATE_PLAYER_ID'
  | 'DUPLICATE_GROUP_ID'
  | 'INVALID_PLAYER'
  | 'INVALID_GROUP'
  | 'INVALID_COURT'
  | 'INVALID_TARGET'
  | 'INVALID_SCORE'
  | 'KNOCKOUT_TIE_NOT_ALLOWED'
  | 'KNOCKOUT_RESET_NOT_ALLOWED'
  | 'KNOCKOUT_DOWNSTREAM_STARTED'
  | 'INVALID_STATE'
  | 'MATCH_NOT_FOUND'
  | 'LATE_JOIN_BLOCKED'
  | 'GROUP_MERGE_INVALID'
  | 'FORMAT_LOCKED'
  | 'MATCH_VOIDED'
  | 'GROUP_MOVE_INVALID'
  | 'GROUP_MOVE_TOO_FEW_PLAYERS'
  | 'GROUP_MOVE_FINALS_STARTED'
  | 'GROUP_GENDER_MISMATCH'
  | 'SUBSTITUTION_INVALID'
  | 'SUBSTITUTION_CONFLICT'
  | 'PRESENCE_INVALID'
  | 'PRESENCE_TOO_FEW_PLAYERS'
  | 'PRESENCE_FINALS_STARTED'
  | 'MULTI_GROUP_PLAYER_BUSY'
  | 'MULTI_GROUP_PLAYER_REST'
  | 'MULTI_GROUP_REOPEN_CLASH';

export interface EngineError {
  code: EngineErrorCode;
  message: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: EngineError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T = never>(code: EngineErrorCode, message: string): Result<T> {
  return { ok: false, error: { code, message } };
}

export function isOk<T>(result: Result<T>): result is { ok: true; value: T } {
  return result.ok;
}
