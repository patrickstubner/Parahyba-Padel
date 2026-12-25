import { applyScore, createTournament, generateRound } from '../../../src/engine/index.ts';
import type { TournamentInput, TournamentState } from '../../../src/engine/types.ts';

export function playerIds(count: number, prefix = 'p'): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`);
}

export function makePlayers(count: number, groupId: string | null = null, prefix = 'p') {
  return playerIds(count, prefix).map((id, index) => ({
    id,
    name: `Player ${index + 1}`,
    groupId,
  }));
}

export function mustCreate(input: TournamentInput): TournamentState {
  const created = createTournament(input);
  if (!created.ok) {
    throw new Error(`${created.error.code}: ${created.error.message}`);
  }
  return created.value;
}

export function mustRound(state: TournamentState, options?: Parameters<typeof generateRound>[1]) {
  const generated = generateRound(state, options);
  if (!generated.ok) {
    throw new Error(`${generated.error.code}: ${generated.error.message}`);
  }
  return generated.value;
}

export function scoreRound(state: TournamentState, scoreA = 6, scoreB = 0): TournamentState {
  let next = state;
  const roundNumbers = new Map<string, number>();
  for (const match of next.matches) {
    const key = match.groupId ?? '';
    roundNumbers.set(key, Math.max(roundNumbers.get(key) ?? 0, match.roundNumber));
  }
  for (const match of next.matches) {
    const key = match.groupId ?? '';
    if (match.roundNumber !== roundNumbers.get(key) || match.status === 'done') {
      continue;
    }
    const applied = applyScore(next, match.id, scoreA, scoreB);
    if (!applied.ok) {
      throw new Error(`${applied.error.code}: ${applied.error.message}`);
    }
    next = applied.value;
  }
  return next;
}

export function americanoInput(overrides: Partial<TournamentInput> = {}): TournamentInput {
  return {
    format: 'americano',
    courtCount: 2,
    players: makePlayers(8),
    ...overrides,
  };
}

export function mexicanoInput(overrides: Partial<TournamentInput> = {}): TournamentInput {
  return {
    format: 'mexicano',
    courtCount: 2,
    players: makePlayers(8),
    mexicanoOption: 'ranked',
    ...overrides,
  };
}
