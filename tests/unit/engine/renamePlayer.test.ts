import { describe, expect, it } from '@rstest/core';
import {
  applyScore,
  computeStandings,
  computeTeamStandings,
  generateRound,
  renamePlayer,
  setPlayerPresence,
  substitutePlayer,
  voidMatch,
} from '../../../src/engine/index.ts';
import type { TournamentState } from '../../../src/engine/types.ts';
import { makePlayers, mustCreate, scoreRound } from './helpers.ts';

function open(variant: 'team' | 'individual' | 'mixed', count = 8, extra: Record<string, unknown> = {}): TournamentState {
  const created = mustCreate({ format: 'americano', americanoVariant: variant, courtCount: 2, players: makePlayers(count), ...extra });
  if (created.groups.length > 0) {
    let grouped = created;
    for (const group of created.groups) {
      const gen = generateRound(grouped, { groupId: group.id });
      if (!gen.ok) throw new Error(gen.error.message);
      grouped = gen.value.state;
    }
    return grouped;
  }
  const gen = generateRound(created);
  if (!gen.ok) throw new Error(gen.error.message);
  return gen.value.state;
}

function mexicano(count = 8): TournamentState {
  const created = mustCreate({ format: 'mexicano', courtCount: 2, players: makePlayers(count) });
  const gen = generateRound(created);
  if (!gen.ok) throw new Error(gen.error.message);
  return gen.value.state;
}

function nameOf(state: TournamentState, id: string): string {
  return state.players.find((player) => player.id === id)!.name;
}

function withoutNames(state: TournamentState) {
  return { ...state, players: state.players.map((player) => ({ ...player, name: '' })) };
}

describe('renamePlayer', () => {
  for (const variant of ['individual', 'mixed', 'team'] as const) {
    it(`renames a player in ${variant} Americano without touching matches or scores`, () => {
      let state = open(variant);
      state = scoreRound(state);
      const before = state;
      const result = renamePlayer(state, 'p1', '  Renamed One  ');
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.changed).toBe(true);
      expect(nameOf(result.value, 'p1')).toBe('Renamed One');
      expect(result.value.matches).toEqual(before.matches);
      expect(withoutNames(result.value)).toEqual(withoutNames(before));
      expect(nameOf(state, 'p1')).toBe('Player 1');
      if (variant === 'team') {
        const labels = computeTeamStandings(result.value).map((row) => row.name);
        expect(labels.some((label) => label.includes('Renamed One'))).toBe(true);
        expect(labels.some((label) => label.includes('Player 1'))).toBe(false);
      } else {
        const rows = computeStandings(result.value);
        expect(rows.find((row) => row.playerId === 'p1')!.name).toBe('Renamed One');
      }
    });
  }

  it('renames a Mexicano player and keeps standings values intact', () => {
    let state = mexicano();
    state = scoreRound(state, 4, 2);
    const beforeRows = computeStandings(state);
    const result = renamePlayer(state, 'p3', 'Mexi Three');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const afterRows = computeStandings(result.value);
    const byId = (rows: typeof beforeRows) => [...rows].sort((a, b) => a.playerId.localeCompare(b.playerId)).map((row) => ({ ...row, name: '', rank: 0 }));
    expect(byId(afterRows)).toEqual(byId(beforeRows));
    expect(afterRows.find((row) => row.playerId === 'p3')!.name).toBe('Mexi Three');
  });

  it('keeps scored, voided and unplayed matches unchanged', () => {
    let state = open('individual');
    state = scoreRound(state);
    const voided = voidMatch(state, state.matches[0]!.id);
    if (!voided.ok) throw new Error(voided.error.message);
    state = voided.value;
    const gen = generateRound(state);
    if (!gen.ok) throw new Error(gen.error.message);
    state = gen.value.state;
    expect(state.matches.some((match) => match.voided === true)).toBe(true);
    const result = renamePlayer(state, 'p2', 'Second');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.matches).toEqual(state.matches);
  });

  it('renames players that appear in knockout matches', () => {
    let state = open('individual', 8, { finalsEnabled: true, finalsMode: 'semifinals_final', maxRounds: 1 });
    state = scoreRound(state);
    const gen = generateRound(state);
    if (!gen.ok) throw new Error(gen.error.message);
    state = gen.value.state;
    expect(state.matches.some((match) => match.stage !== undefined)).toBe(true);
    const knockoutPlayer = state.matches.find((match) => match.stage !== undefined)!.teamA[0];
    const result = renamePlayer(state, knockoutPlayer, 'Knockout Name');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(nameOf(result.value, knockoutPlayer)).toBe('Knockout Name');
    expect(result.value.matches).toEqual(state.matches);
  });

  it('allows a case-only rename of the same player', () => {
    const created = mustCreate({
      format: 'mexicano',
      courtCount: 1,
      players: [
        { id: 'p1', name: 'carol c', groupId: null },
        ...makePlayers(5).map((player, index) => ({ ...player, id: 'q' + index, name: 'Other ' + index })),
      ],
    });
    const result = renamePlayer(created, 'p1', 'Carol C');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.changed).toBe(true);
    expect(nameOf(result.value, 'p1')).toBe('Carol C');
  });

  it('rejects a case-insensitive duplicate of another player', () => {
    const state = mexicano();
    const result = renamePlayer(state, 'p1', 'player 2');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DUPLICATE_NAME');
  });

  it('rejects empty or whitespace-only names', () => {
    const state = mexicano();
    for (const value of ['', '   ', '\t\n']) {
      const result = renamePlayer(state, 'p1', value);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('EMPTY_NAME');
    }
  });

  it('rejects names longer than 80 characters and unknown players', () => {
    const state = mexicano();
    const tooLong = renamePlayer(state, 'p1', 'x'.repeat(81));
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.error.code).toBe('NAME_TOO_LONG');
    const unknown = renamePlayer(state, 'does-not-exist', 'Someone');
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.error.code).toBe('INVALID_PLAYER');
  });

  it('is a no-op when the trimmed name is unchanged', () => {
    const state = mexicano();
    const result = renamePlayer(state, 'p1', '  Player 1 ');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.changed).toBe(false);
    expect(result.value).toBe(state);
  });

  it('resolves a player by name when no id matches', () => {
    const state = mexicano();
    const result = renamePlayer(state, 'Player 4', 'Four');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(nameOf(result.value, 'p4')).toBe('Four');
  });

  it('renames a temporarily disabled late-arrival player', () => {
    const state = mexicano(6);
    const disabled = setPlayerPresence(state, 'p1', false);
    if (!disabled.ok) throw new Error(disabled.error.message);
    const result = renamePlayer(disabled.value.state, 'p1', 'Late Larry');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const player = result.value.players.find((item) => item.id === 'p1')!;
    expect(player.name).toBe('Late Larry');
    expect(player.active).toBe(false);
    expect(result.value.matches).toEqual(disabled.value.state.matches);
  });

  it('renames a substituted player and the injured record consistently', () => {
    const state = open('individual');
    const sub = substitutePlayer(state, 'p1', { kind: 'walk_in', name: 'Walk In' });
    if (!sub.ok) throw new Error(sub.error.message);
    const subId = sub.value.substitutePlayerId;
    const renamedSub = renamePlayer(sub.value.state, subId, 'Walk In Renamed');
    expect(renamedSub.ok).toBe(true);
    if (!renamedSub.ok) return;
    expect(nameOf(renamedSub.value, subId)).toBe('Walk In Renamed');
    expect(nameOf(renamedSub.value, 'p1')).toBe('Player 1');

    const renamedInjured = renamePlayer(renamedSub.value, 'p1', 'Injured One');
    expect(renamedInjured.ok).toBe(true);
    if (!renamedInjured.ok) return;
    expect(nameOf(renamedInjured.value, 'p1')).toBe('Injured One');
    expect(renamedInjured.value.matches).toEqual(renamedSub.value.matches);
  });

  it('renames every record of the same person when an existing player substitutes', () => {
    const state = open('individual', 12, {
      groups: [
        { id: 'g1', name: 'A' },
        { id: 'g2', name: 'B' },
      ],
      players: [...makePlayers(6, 'g1', 'a'), ...makePlayers(6, 'g2', 'b').map((p, i) => ({ ...p, name: 'Bee ' + (i + 1) }))],
    });
    let ready = state;
    for (const m of ready.matches.filter((m) => [...m.teamA, ...m.teamB].includes('b1'))) {
      const scored = applyScore(ready, m.id, 4, 2);
      if (scored.ok) ready = scored.value;
    }
    const sub = substitutePlayer(ready, 'a1', { kind: 'other_team', playerId: 'b1' }, { allowMultiGroupRestOverride: true });
    if (!sub.ok) throw new Error(sub.error.message);
    const result = renamePlayer(sub.value.state, 'b1', 'Bee One New');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(nameOf(result.value, 'b1')).toBe('Bee One New');
    expect(nameOf(result.value, sub.value.substitutePlayerId)).toBe('Bee One New');
    // The person's own other record is not treated as a duplicate.
    const again = renamePlayer(result.value, sub.value.substitutePlayerId, 'bee one new');
    expect(again.ok).toBe(true);
  });
});
