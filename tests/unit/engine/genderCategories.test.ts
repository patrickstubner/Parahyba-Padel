import { describe, expect, it } from '@rstest/core';
import {
  addLateJoiner,
  applyScore,
  createTournament,
  generateRound,
  inferGroupGenderCategoryFromName,
  isGenderAllowedInGroup,
  movePlayerToGroup,
  seededPairsForFinals,
  substitutePlayer,
  substitutionCandidates,
  validateGroupGenderMembers,
} from '../../../src/engine/index.ts';
import type { MexicanoAlgoInput, Player, TournamentState } from '../../../src/engine/types.ts';

function genderOf(state: TournamentState, id: string) {
  return state.players.find((p) => p.id === id)?.gender;
}

function assertAllTeamsMixed(state: TournamentState, roundNumber: number, groupId = 'g1') {
  const matches = state.matches.filter((m) => m.groupId === groupId && m.roundNumber === roundNumber);
  expect(matches.length).toBeGreaterThan(0);
  for (const match of matches) {
    for (const team of [match.teamA, match.teamB]) {
      const g0 = genderOf(state, team[0]);
      const g1 = genderOf(state, team[1]);
      expect(g0).toBeDefined();
      expect(g1).toBeDefined();
      expect(g0).not.toBe(g1);
    }
  }
}

describe('group gender categories — validation and inference', () => {
  it('infers category from (M), (F), (Mix) suffixes and defaults to all', () => {
    expect(inferGroupGenderCategoryFromName('Iniciante (M)')).toBe('men');
    expect(inferGroupGenderCategoryFromName('Iniciante(F)')).toBe('women');
    expect(inferGroupGenderCategoryFromName('Avançado (Mix)')).toBe('mixed');
    expect(inferGroupGenderCategoryFromName('Intermediário (Misto)')).toBe('mixed');
    expect(inferGroupGenderCategoryFromName('Iniciante')).toBe('all');
  });

  it('enforces opposite-gender rule while allowing unset gender and Mixed/All', () => {
    expect(isGenderAllowedInGroup('male', 'men')).toBe(true);
    expect(isGenderAllowedInGroup('female', 'men')).toBe(false);
    expect(isGenderAllowedInGroup('female', 'women')).toBe(true);
    expect(isGenderAllowedInGroup('male', 'women')).toBe(false);
    expect(isGenderAllowedInGroup(undefined, 'men')).toBe(true);
    expect(isGenderAllowedInGroup(undefined, 'women')).toBe(true);
    expect(isGenderAllowedInGroup('male', 'mixed')).toBe(true);
    expect(isGenderAllowedInGroup('female', 'mixed')).toBe(true);
    expect(isGenderAllowedInGroup('male', 'all')).toBe(true);
    expect(isGenderAllowedInGroup('female', 'all')).toBe(true);
  });

  it('validates group members for missing/wrong gender, uneven mixed, and fixed teams', () => {
    const menCheck = validateGroupGenderMembers(
      'men',
      [
        { id: 'p1', gender: 'male' },
        { id: 'p2', gender: 'female' },
        { id: 'p3' },
        { id: 'p4', gender: 'male' },
      ],
      false,
    );
    expect(menCheck.wrongGenderCount).toBe(1);
    expect(menCheck.missingGenderCount).toBe(1);
    expect(menCheck.impossiblePairing).toBe(true);
    expect(menCheck.blockReason).toBe('wrong_gender');

    const unevenMixed = validateGroupGenderMembers(
      'mixed',
      [
        { id: 'm1', gender: 'male' },
        { id: 'm2', gender: 'male' },
        { id: 'm3', gender: 'male' },
        { id: 'f1', gender: 'female' },
        { id: 'f2', gender: 'female' },
      ],
      false,
    );
    expect(unevenMixed.unevenMixed).toBe(true);
    expect(unevenMixed.impossiblePairing).toBe(false);

    const impossibleMixed = validateGroupGenderMembers(
      'mixed',
      [
        { id: 'm1', gender: 'male' },
        { id: 'm2', gender: 'male' },
        { id: 'm3', gender: 'male' },
        { id: 'f1', gender: 'female' },
      ],
      false,
    );
    expect(impossibleMixed.impossiblePairing).toBe(true);
    expect(impossibleMixed.blockReason).toBe('mixed_min');

    const reorderedFixedTeams = validateGroupGenderMembers(
      'mixed',
      [
        { id: 'm1', gender: 'male' },
        { id: 'm2', gender: 'male' },
        { id: 'f1', gender: 'female' },
        { id: 'f2', gender: 'female' },
      ],
      true,
    );
    expect(reorderedFixedTeams.impossiblePairing).toBe(false);
    expect(reorderedFixedTeams.validFixedTeams).toBe(2);

    const badFixedTeams = validateGroupGenderMembers(
      'mixed',
      [
        { id: 'm1', gender: 'male' },
        { id: 'm2', gender: 'male' },
        { id: 'f1', gender: 'female' },
        { id: 'f2', gender: 'female' },
        { id: 'u1' },
        { id: 'u2' },
      ],
      true,
    );
    expect(badFixedTeams.impossiblePairing).toBe(true);
    expect(badFixedTeams.blockReason).toBe('mixed_fixed_teams');

    const goodFixedTeams = validateGroupGenderMembers(
      'mixed',
      [
        { id: 'm1', gender: 'male' },
        { id: 'f1', gender: 'female' },
        { id: 'm2', gender: 'male' },
        { id: 'f2', gender: 'female' },
      ],
      true,
    );
    expect(goodFixedTeams.impossiblePairing).toBe(false);
    expect(goodFixedTeams.validFixedTeams).toBe(2);
  });

  it('rejects creating a tournament with opposite-gender player in a single-gender group', () => {
    const res = createTournament({
      format: 'americano',
      americanoVariant: 'individual',
      courtCount: 1,
      groups: [{ id: 'g1', name: 'Men', genderCategory: 'men' }],
      players: [
        { id: 'p1', name: 'M1', groupId: 'g1', gender: 'male' },
        { id: 'p2', name: 'M2', groupId: 'g1', gender: 'male' },
        { id: 'p3', name: 'M3', groupId: 'g1', gender: 'male' },
        { id: 'p4', name: 'F1', groupId: 'g1', gender: 'female' },
      ],
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe('GROUP_GENDER_MISMATCH');
  });
});

describe('Mixed group pairing in Americano and Mexicano', () => {
  it('always pairs 1 man + 1 woman in Americano Mixed groups including odd/unequal counts and finals seeding', () => {
    const players: Array<Partial<Player> & { id: string; name: string }> = [
      { id: 'm1', name: 'M1', groupId: 'g1', gender: 'male' },
      { id: 'm2', name: 'M2', groupId: 'g1', gender: 'male' },
      { id: 'm3', name: 'M3', groupId: 'g1', gender: 'male' },
      { id: 'f1', name: 'F1', groupId: 'g1', gender: 'female' },
      { id: 'f2', name: 'F2', groupId: 'g1', gender: 'female' },
      { id: 'u1', name: 'Unset', groupId: 'g1' },
    ];
    const created = createTournament({
      format: 'americano',
      americanoVariant: 'individual',
      finalsEnabled: true,
      courtCount: 2,
      groups: [{ id: 'g1', name: 'Mix', genderCategory: 'mixed' }],
      players,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    let state = created.value;
    for (let r = 1; r <= 3; r += 1) {
      const gen = generateRound(state, { groupId: 'g1' });
      expect(gen.ok).toBe(true);
      if (!gen.ok) return;
      state = gen.value.state;
      assertAllTeamsMixed(state, r);
      // Unset player must not be paired in strict Mixed
      expect(gen.value.round.byes).toContain('u1');
      for (const m of gen.value.round.matches) {
        const scored = applyScore(state, m.id, 4, 2);
        if (!scored.ok) throw new Error(scored.error.message);
        state = scored.value;
      }
    }

    // Finals seeding pairs top man with top woman
    const seeds = seededPairsForFinals(state, 'g1');
    expect(seeds.length).toBe(2);
    for (const [a, b] of seeds) {
      expect(genderOf(state, a)).not.toBe(genderOf(state, b));
    }
  });

  const mexicanoModes: MexicanoAlgoInput[] = [
    'ranked',
    'random',
    'rematch_avoidance',
    'balanced',
    'court_priority',
    'super_mexicano',
    'elo',
  ];

  for (const mode of mexicanoModes) {
    it(`always pairs 1 man + 1 woman in Mexicano (${mode}) with unequal counts (5M + 4F)`, () => {
      const players: Array<Partial<Player> & { id: string; name: string }> = [
        { id: 'm1', name: 'M1', groupId: 'g1', gender: 'male' },
        { id: 'm2', name: 'M2', groupId: 'g1', gender: 'male' },
        { id: 'm3', name: 'M3', groupId: 'g1', gender: 'male' },
        { id: 'm4', name: 'M4', groupId: 'g1', gender: 'male' },
        { id: 'm5', name: 'M5', groupId: 'g1', gender: 'male' },
        { id: 'f1', name: 'F1', groupId: 'g1', gender: 'female' },
        { id: 'f2', name: 'F2', groupId: 'g1', gender: 'female' },
        { id: 'f3', name: 'F3', groupId: 'g1', gender: 'female' },
        { id: 'f4', name: 'F4', groupId: 'g1', gender: 'female' },
      ];
      const created = createTournament({
        format: 'mexicano',
        mexicanoOption: mode,
        courtCount: 2,
        groups: [{ id: 'g1', name: 'Mix', genderCategory: 'mixed' }],
        players,
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      let state = created.value;
      for (let r = 1; r <= 3; r += 1) {
        const gen = generateRound(state, { groupId: 'g1' });
        expect(gen.ok).toBe(true);
        if (!gen.ok) return;
        state = gen.value.state;
        expect(gen.value.round.matches.length).toBe(2);
        assertAllTeamsMixed(state, r);
        for (const m of gen.value.round.matches) {
          const scored = applyScore(state, m.id, 4, 2);
          if (!scored.ok) throw new Error(scored.error.message);
          state = scored.value;
        }
      }
    });
  }
});

describe('late arrival, live move-group, and emergency substitution guards', () => {
  function setupTwoGroups(): TournamentState {
    const created = createTournament({
      format: 'americano',
      americanoVariant: 'individual',
      courtCount: 2,
      groups: [
        { id: 'gM', name: 'Men', genderCategory: 'men' },
        { id: 'gF', name: 'Women', genderCategory: 'women' },
      ],
      players: [
        { id: 'm1', name: 'M1', groupId: 'gM', gender: 'male' },
        { id: 'm2', name: 'M2', groupId: 'gM', gender: 'male' },
        { id: 'm3', name: 'M3', groupId: 'gM', gender: 'male' },
        { id: 'm4', name: 'M4', groupId: 'gM', gender: 'male' },
        { id: 'm5', name: 'M5', groupId: 'gM', gender: 'male' },
        { id: 'f1', name: 'F1', groupId: 'gF', gender: 'female' },
        { id: 'f2', name: 'F2', groupId: 'gF', gender: 'female' },
        { id: 'f3', name: 'F3', groupId: 'gF', gender: 'female' },
        { id: 'f4', name: 'F4', groupId: 'gF', gender: 'female' },
        { id: 'f5', name: 'F5', groupId: 'gF', gender: 'female' },
      ],
    });
    if (!created.ok) throw new Error(created.error.message);
    const state = generateRound(created.value, { groupId: 'gM' });
    if (!state.ok) throw new Error(state.error.message);
    const state2 = generateRound(state.value.state, { groupId: 'gF' });
    if (!state2.ok) throw new Error(state2.error.message);
    return state2.value.state;
  }

  it('rejects opposite-gender late arrivals and live group moves', () => {
    const state = setupTwoGroups();
    const badLate = addLateJoiner(state, { id: 'fLate', name: 'Late F', groupId: 'gM', gender: 'female' });
    expect(badLate.ok).toBe(false);
    if (!badLate.ok) expect(badLate.error.code).toBe('GROUP_GENDER_MISMATCH');

    const okLateUnset = addLateJoiner(state, { id: 'uLate', name: 'Late Unset', groupId: 'gM' });
    expect(okLateUnset.ok).toBe(true);

    const badMove = movePlayerToGroup(state, 'm5', 'gF');
    expect(badMove.ok).toBe(false);
    if (!badMove.ok) expect(badMove.error.code).toBe('GROUP_GENDER_MISMATCH');
  });

  it('blocks opposite-gender substitution by default, allows with emergency override, and still enforces clash rule', () => {
    const state = setupTwoGroups();
    // f5 is active in gF and NOT playing in gF's single open match (only 4 of 5 play), so no clash for f5!
    const gFMatch = state.matches.find((m) => m.groupId === 'gF')!;
    const gFPlaying = new Set([...gFMatch.teamA, ...gFMatch.teamB]);
    const freeFemale = ['f1', 'f2', 'f3', 'f4', 'f5'].find((id) => !gFPlaying.has(id))!;
    const busyFemale = [...gFPlaying][0]!;

    const gMMatch = state.matches.find((m) => m.groupId === 'gM')!;
    const injuredMale = gMMatch.teamA[0];

    // Default: opposite-gender candidates are filtered out and substitution is rejected
    expect(substitutionCandidates(state, injuredMale).some((c) => c.playerId === freeFemale)).toBe(false);
    const blocked = substitutePlayer(state, injuredMale, { kind: 'other_team', playerId: freeFemale });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.code).toBe('GROUP_GENDER_MISMATCH');

    // Emergency override allows free female reserve
    expect(substitutionCandidates(state, injuredMale, { allowAnyGenderOverride: true }).some((c) => c.playerId === freeFemale)).toBe(true);
    const allowed = substitutePlayer(
      state,
      injuredMale,
      { kind: 'other_team', playerId: freeFemale },
      { allowAnyGenderOverride: true },
    );
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.value.genderOverrideUsed).toBe(true);
    }

    // Even WITH emergency override, hard multi-group clash rule (on two courts at once) is NEVER relaxed
    const clashBlocked = substitutePlayer(
      state,
      injuredMale,
      { kind: 'other_team', playerId: busyFemale },
      { allowAnyGenderOverride: true, allowMultiGroupRestOverride: true },
    );
    expect(clashBlocked.ok).toBe(false);
    if (!clashBlocked.ok) expect(clashBlocked.error.code).toBe('MULTI_GROUP_PLAYER_BUSY');
  });
});
