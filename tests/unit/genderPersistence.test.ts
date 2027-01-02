import { describe, expect, it } from '@rstest/core';
import { createElement } from 'react';
import { render } from '@testing-library/react';
import { onRequestGet } from '../../functions/api/t/[slug].ts';
import { parsePublicTournament, storedTournamentFromPublic } from '../../src/lib/publicTournament.ts';
import { COPY } from '../../src/i18n.ts';
import { LiveScreen } from '../../src/ui/LiveScreen.tsx';
import { TvScreen } from '../../src/ui/TvScreen.tsx';
import { onRequestPut } from '../../functions/api/t/[slug]/snapshot.ts';
import { loadPublicTournament } from '../../functions/lib/publicTournament.ts';
import { ADMIN_SESSION_COOKIE, createAdminSessionValue } from '../../functions/lib/adminSession.ts';
import { applyGripoImport, parseDelimitedRoster, parseTextRoster } from '../../src/lib/gripoImport.ts';
import { emptyDraft } from '../../src/state/templates.ts';
import type { D1Database, Env } from '../../functions/types.ts';

function makeContext(db: D1Database, request: Request, slug = 'gender-test') {
  return {
    request,
    env: { DB: db, SESSION_SIGNING_KEY: 'test-signing-key-0000000000000000', ADMIN_EMAIL: 'org@club.test' } as unknown as Env,
    params: { slug },
    waitUntil: () => {},
    passThroughOnException: () => {},
    next: async () => new Response('not found', { status: 404 }),
    data: {},
  };
}

function makeMemoryDb(opts: { hasGenderColumns?: boolean } = {}) {
  const hasGenderColumns = opts.hasGenderColumns ?? true;
  const tournaments = new Map<string, Record<string, unknown>>();
  const groups: Record<string, unknown>[] = [];
  const courts: Record<string, unknown>[] = [];
  const players: Record<string, unknown>[] = [];
  const rounds: Record<string, unknown>[] = [];
  const matches: Record<string, unknown>[] = [];

  const execSql = (sql: string, params: unknown[]) => {
    const trimmed = sql.trim();
    if (!hasGenderColumns && (/\bgender_category\b/i.test(trimmed) || /\bgender\b/i.test(trimmed))) {
      const col = /\bgender_category\b/i.test(trimmed) ? 'gender_category' : 'gender';
      throw new Error(`D1_ERROR: no such column: ${col}`);
    }
    if (/^INSERT INTO tournaments/i.test(trimmed)) {
      tournaments.set(String(params[0]), {
        id: params[0],
        slug: params[1],
        created_by: params[2],
        title: params[3],
        event_date: params[4],
        format: params[5],
        score_unit: params[6],
        score_mode: params[7],
        target_value: params[8],
        start_time: params[9],
        end_time: params[10],
        schedule_days: params[11],
        status: params[12],
        version: params[13],
        revision: params[14],
        is_test: params[15],
        is_private_test: params[18],
        private_view_key: params[20],
        multi_group_overrides: null,
      });
    } else if (/^UPDATE tournaments SET multi_group_overrides/i.test(trimmed)) {
      const row = tournaments.get(String(params[1]));
      if (row) row.multi_group_overrides = params[0];
    } else if (/^DELETE FROM groups/i.test(trimmed)) {
      groups.length = 0;
    } else if (/^DELETE FROM courts/i.test(trimmed)) {
      courts.length = 0;
    } else if (/^DELETE FROM players/i.test(trimmed)) {
      players.length = 0;
    } else if (/^DELETE FROM rounds/i.test(trimmed)) {
      rounds.length = 0;
    } else if (/^DELETE FROM matches/i.test(trimmed)) {
      matches.length = 0;
    } else if (/^INSERT INTO groups/i.test(trimmed)) {
      groups.push({
        id: params[0],
        tournament_id: params[1],
        name: params[2],
        court_count: params[3],
        color: params[4],
        court_priorities: params[5],
        ...(hasGenderColumns ? { gender_category: params[6] } : {}),
      });
    } else if (/^INSERT INTO courts/i.test(trimmed)) {
      courts.push({ id: params[0], tournament_id: params[1], position: params[2], name: params[3], livestream_url: params[4] });
    } else if (/^INSERT INTO players/i.test(trimmed)) {
      players.push({
        id: params[0],
        tournament_id: params[1],
        group_id: params[2],
        name: params[3],
        active: params[4],
        joined_from_round: params[5],
        ...(hasGenderColumns ? { gender: params[6] } : {}),
      });
    } else if (/^INSERT INTO rounds/i.test(trimmed)) {
      rounds.push({ id: params[0], tournament_id: params[1], group_id: params[2], round_number: params[3], pairing_mode: params[4] });
    } else if (/^INSERT INTO matches/i.test(trimmed)) {
      matches.push({
        id: params[0],
        tournament_id: params[1],
        group_id: params[2],
        round_number: params[3],
        court_number: params[4],
        team_a_p1: params[5],
        team_a_p2: params[6],
        team_b_p1: params[7],
        team_b_p2: params[8],
        score_a: params[9],
        score_b: params[10],
        status: params[11],
        voided: params[15],
        stage: params[16],
        placement_rank: params[17],
        finish_seq: params[18],
      });
    }
  };

  const querySql = (sql: string, params: unknown[]) => {
    const trimmed = sql.trim();
    if (!hasGenderColumns && (/\bgender_category\b/i.test(trimmed) || /\bgender\b/i.test(trimmed))) {
      const col = /\bgender_category\b/i.test(trimmed) ? 'gender_category' : 'gender';
      throw new Error(`D1_ERROR: no such column: ${col}`);
    }
    if (/FROM tournaments\s+WHERE/i.test(trimmed)) {
      const row = [...tournaments.values()].find((t) => params.includes(t.slug) || params.includes(t.id)) ?? null;
      return row ? [row] : [];
    }
    if (/SELECT multi_group_overrides FROM tournaments/i.test(trimmed)) {
      const row = tournaments.get(String(params[0]));
      return row ? [{ multi_group_overrides: row.multi_group_overrides }] : [];
    }
    if (/FROM groups WHERE tournament_id = ?/i.test(trimmed)) return groups;
    if (/FROM courts WHERE tournament_id = ?/i.test(trimmed)) return courts;
    if (/FROM players WHERE tournament_id = ?/i.test(trimmed)) return players;
    if (/FROM matches WHERE tournament_id = ?/i.test(trimmed)) return matches;
    if (/FROM rounds WHERE tournament_id = ?/i.test(trimmed)) return rounds;
    if (/rate_limits/i.test(trimmed)) return [{ count: 1 }];
    if (/FROM sponsors/i.test(trimmed)) return [];
    if (/FROM user_accounts/i.test(trimmed)) return [{ id: 'u1', email: 'org@club.test', display_name: 'Organizer', role: 'admin', password_hash: 'x', session_version: 1, disabled_at: null }];
    if (/FROM users WHERE email/i.test(trimmed)) return [];
    return [];
  };

  const makeStmt = (sql: string, params: unknown[] = []) => ({
    bind: (...next: unknown[]) => makeStmt(sql, next),
    first: async () => querySql(sql, params)[0] ?? null,
    all: async () => ({ results: querySql(sql, params) }),
    run: async () => {
      execSql(sql, params);
      return { success: true, meta: { changes: 1 } };
    },
  });

  const db = {
    prepare: (sql: string) => makeStmt(sql),
    batch: async (stmts: Array<{ run: () => Promise<unknown> }>) => {
      for (const s of stmts) await s.run();
      return [];
    },
  } as unknown as D1Database;

  return { db, tournaments, groups, players };
}

function baseSnapshot(overrides: Record<string, unknown> = {}) {
  return {
    id: 't-gender',
    title: 'Gender Cup',
    eventDate: '2027-01-02',
    format: 'americano',
    status: 'live',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    startTime: '18:00',
    endTime: '21:00',
    revision: 1,
    pairingMode: 'americano_individual',
    isTest: false,
    isPrivateTest: false,
    groups: [{ id: 'g1', name: 'Men', courtCount: 1, genderCategory: 'men' }],
    courts: [{ number: 1, name: 'Quadra 1', livestreamUrl: null }],
    players: [
      { id: 'p1', name: 'M1', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
      { id: 'p2', name: 'M2', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
      { id: 'p3', name: 'M3', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
      { id: 'p4', name: 'M4', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
    ],
    matches: [],
    groupRounds: { g1: 1 },
    ...overrides,
  };
}

describe('server-side gender validation, persistence, and migration 0014 fallback', () => {
  it('validates enums, blocks opposite-gender players, allows logged emergency substitute, and round-trips through D1', async () => {
    const secret = 'test-signing-key-0000000000000000';
    const token = await createAdminSessionValue(secret, { kind: 'admin', ver: 1, exp: Math.floor(Date.now() / 1000) + 3600, uid: 'u1', eml: 'org@club.test' });
    const cookie = `${ADMIN_SESSION_COOKIE}=${token}`;

    const { db, tournaments } = makeMemoryDb({ hasGenderColumns: true });

    // Invalid enum rejected with 400
    const badEnum = await onRequestPut(
      makeContext(
        db,
        new Request('https://example.test/api/t/gender-test/snapshot', {
          method: 'PUT',
          headers: { 'content-type': 'application/json', origin: 'https://example.test', cookie },
          body: JSON.stringify(baseSnapshot({ groups: [{ id: 'g1', name: 'Bad', courtCount: 1, genderCategory: 'invalid' }] })),
        }),
      ),
    );
    expect(badEnum.status).toBe(400);

    // Opposite gender in single-gender group rejected with 400
    const badGender = await onRequestPut(
      makeContext(
        db,
        new Request('https://example.test/api/t/gender-test/snapshot', {
          method: 'PUT',
          headers: { 'content-type': 'application/json', origin: 'https://example.test', cookie },
          body: JSON.stringify(
            baseSnapshot({
              players: [
                { id: 'p1', name: 'M1', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
                { id: 'p2', name: 'F1', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'female' },
              ],
            }),
          ),
        }),
      ),
    );
    expect(badGender.status).toBe(400);

    // Valid snapshot with emergency female substitute backed by gender_substitution override succeeds
    const emergencyOk = await onRequestPut(
      makeContext(
        db,
        new Request('https://example.test/api/t/gender-test/snapshot', {
          method: 'PUT',
          headers: { 'content-type': 'application/json', origin: 'https://example.test', cookie },
          body: JSON.stringify(
            baseSnapshot({
              players: [
                { id: 'p1', name: 'M1', groupId: 'g1', active: false, joinedFromRound: 1, gender: 'male' },
                { id: 'sub-1--f9--p1', name: 'Ana Reserve', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'female' },
                { id: 'p2', name: 'M2', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
                { id: 'p3', name: 'M3', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
                { id: 'p4', name: 'M4', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
              ],
              multiGroupOverrides: [
                {
                  at: '2027-01-02T18:10:00.000Z',
                  by: 'spoofed-client-name',
                  kind: 'gender_substitution',
                  groupId: 'g1',
                  roundNumber: null,
                  matchIds: ['m1'],
                  person: 'Ana Reserve',
                  substitutePlayerId: 'sub-1--f9--p1',
                  replacedPlayerId: 'p1',
                  substituteGender: 'female',
                },
              ],
              matches: [
                {
                  id: 'm1',
                  groupId: 'g1',
                  roundNumber: 1,
                  courtNumber: 1,
                  teamA: ['sub-1--f9--p1', 'p2'],
                  teamB: ['p3', 'p4'],
                  scoreA: null,
                  scoreB: null,
                  status: 'scheduled',
                },
              ],
            }),
          ),
        }),
      ),
    );
    expect(emergencyOk.status).toBe(200);

    // Verify server-side author replaced spoofed client name
    const storedOverrides = JSON.parse(String(tournaments.get('t-gender')?.multi_group_overrides));
    expect(storedOverrides[0].kind).toBe('gender_substitution');
    expect(storedOverrides[0].by).toBeTruthy();
    expect(storedOverrides[0].by).not.toBe('spoofed-client-name');

    // Public load keeps group genderCategory but never exposes individual player gender or the override log
    const pub = await loadPublicTournament(db, 'gender-test');
    expect(pub).not.toBeNull();
    const pubGroups = pub?.groups as Array<{ name: string; genderCategory?: string }>;
    const pubPlayers = pub?.players as Array<{ id: string; gender?: string }>;
    expect(pubGroups[0]?.genderCategory).toBe('men');
    expect(pubPlayers.length).toBe(5);
    expect(pubPlayers.every((p) => !('gender' in p))).toBe(true);
    expect((pub as Record<string, unknown>)?.multiGroupOverrides).toBeUndefined();
  });

  it('falls back cleanly on write and public read when migration 0014 columns are missing', async () => {
    const secret = 'test-signing-key-0000000000000000';
    const token = await createAdminSessionValue(secret, { kind: 'admin', ver: 1, exp: Math.floor(Date.now() / 1000) + 3600, uid: 'u1', eml: 'org@club.test' });
    const cookie = `${ADMIN_SESSION_COOKIE}=${token}`;
    const { db } = makeMemoryDb({ hasGenderColumns: false });

    const res = await onRequestPut(
      makeContext(
        db,
        new Request('https://example.test/api/t/gender-test/snapshot', {
          method: 'PUT',
          headers: { 'content-type': 'application/json', origin: 'https://example.test', cookie },
          body: JSON.stringify(baseSnapshot()),
        }),
      ),
    );
    expect(res.status).toBe(200);

    const pub = await loadPublicTournament(db, 'gender-test');
    expect(pub).not.toBeNull();
    const pubGroups = pub?.groups as Array<{ name: string; genderCategory?: string }>;
    const pubPlayers = pub?.players as Array<{ id: string; gender?: string }>;
    expect(pubGroups[0]?.name).toBe('Men');
    expect(pubGroups[0]?.genderCategory).toBeUndefined();
    expect(pubPlayers[0]?.gender).toBeUndefined();
  });
});

describe('import gender column mapping and group category inference', () => {
  it('maps gender/sex columns in CSV and infers category from (Mix)/(M)/(F) group names', () => {
    const csv = [
      'Group,Player,Sexo',
      'Iniciante (Mix),Lucas,Masculino',
      'Iniciante (Mix),Ana,Feminino',
      'Iniciante (Mix),Bruno,M',
      'Iniciante (Mix),Carla,F',
      'Iniciante (Mix),Sam,',
    ].join('\n');

    const parsed = parseDelimitedRoster(csv);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const applied = applyGripoImport(
      emptyDraft('en'),
      {
        groups: parsed.roster.groups.map((g) => ({ name: g.name, players: g.players })),
        ungrouped: parsed.roster.ungrouped,
        playerGenders: parsed.roster.playerGenders,
      },
      'replace',
    );
    const group = applied.draft.groups.find((g) => g.name === 'Iniciante (Mix)');
    expect(group?.genderCategory).toBe('mixed');
    expect(applied.draft.players.find((p) => p.name === 'Lucas')?.gender).toBe('male');
    expect(applied.draft.players.find((p) => p.name === 'Ana')?.gender).toBe('female');
    expect(applied.draft.players.find((p) => p.name === 'Sam')?.gender).toBeUndefined();
  });

  it('leaves gender unset when no gender column is present', () => {
    const parsed = parseTextRoster('Iniciante\nLucas\nAna');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.roster.playerGenders).toBeUndefined();
  });
});

describe('gender review fixes on the server and public views', () => {
  async function setup() {
    const secret = 'test-signing-key-0000000000000000';
    const token = await createAdminSessionValue(secret, {
      kind: 'admin',
      ver: 1,
      exp: Math.floor(Date.now() / 1000) + 3600,
      uid: 'u1',
      eml: 'org@club.test',
    });
    const cookie = `${ADMIN_SESSION_COOKIE}=${token}`;
    const memory = makeMemoryDb();
    const publish = (overrides: Record<string, unknown> = {}) =>
      onRequestPut(
        makeContext(
          memory.db,
          new Request('https://example.test/api/t/gender-test/snapshot', {
            method: 'PUT',
            headers: { 'content-type': 'application/json', origin: 'https://example.test', cookie },
            body: JSON.stringify(baseSnapshot(overrides)),
          }),
        ),
      );
    const getPublic = () =>
      onRequestGet(
        makeContext(memory.db, new Request('https://example.test/api/t/gender-test', { method: 'GET' })),
      );
    return { ...memory, publish, getPublic };
  }

  const sub1 = 'sub-1--w1--p1';
  const sub2 = 'sub-2--w2--p2';
  function emergencyPlayers(extra: Array<Record<string, unknown>> = []) {
    return [
      { id: 'p1', name: 'M1', groupId: 'g1', active: false, joinedFromRound: 1, gender: 'male' },
      { id: sub1, name: 'Ana Reserve', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'female' },
      { id: 'p2', name: 'M2', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
      { id: 'p3', name: 'M3', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
      { id: 'p4', name: 'M4', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
      ...extra,
    ];
  }
  const firstMatch = {
    id: 'm1',
    groupId: 'g1',
    roundNumber: 1,
    courtNumber: 1,
    teamA: [sub1, 'p2'],
    teamB: ['p3', 'p4'],
    scoreA: null,
    scoreB: null,
    status: 'scheduled',
  };
  function entry(overrides: Record<string, unknown> = {}) {
    return {
      at: '2027-01-02T18:10:00.000Z',
      by: 'spoofed-client-name',
      kind: 'gender_substitution',
      groupId: 'g1',
      roundNumber: null,
      matchIds: ['m1'],
      person: 'Ana Reserve',
      substitutePlayerId: sub1,
      replacedPlayerId: 'p1',
      substituteGender: 'female',
      ...overrides,
    };
  }

  it('omits player gender from public GET and still renders the spectator and TV views', async () => {
    const h = await setup();
    const saved = await h.publish({
      groups: [
        { id: 'g1', name: 'Open', courtCount: 1 },
        { id: 'g2', name: 'Duo', courtCount: 1, genderCategory: 'mixed' },
      ],
      players: [
        { id: 'p1', name: 'Lucas', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
        { id: 'p2', name: 'Ana', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'female' },
        { id: 'p3', name: 'Bruno', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'male' },
        { id: 'p4', name: 'Carla', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'female' },
        { id: 'p5', name: 'Diego', groupId: 'g2', active: true, joinedFromRound: 1, gender: 'male' },
      ],
      matches: [{ ...firstMatch, teamA: ['p1', 'p2'] }],
    });
    expect(saved.status).toBe(200);
    expect(h.players.some((p) => p.gender === 'female')).toBe(true);

    const response = await h.getPublic();
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain('"gender"');
    expect(serialized).not.toContain('"female"');
    const parsed = parsePublicTournament(body);
    expect(parsed).not.toBeNull();
    if (!parsed) return;
    expect(parsed.groups.find((g) => g.id === 'g2')?.genderCategory).toBe('mixed');

    const tournament = storedTournamentFromPublic(parsed);
    const spectator = render(
      createElement(LiveScreen, {
        copy: COPY.en,
        locale: 'en',
        tournament,
        pendingScores: {},
        readOnly: true,
        spectator: true,
        onPending: () => {},
        onTournament: () => {},
        onSetup: () => {},
        onToast: () => {},
      }),
    );
    expect(spectator.container.textContent).toContain('Lucas');
    expect(spectator.container.textContent).toContain('Duo (' + COPY.en.groupGenderMixed + ')');
    spectator.unmount();

    const tv = render(createElement(TvScreen, { copy: COPY.en, tournament }));
    expect(tv.container.textContent).toContain('Lucas');
    expect(tv.container.textContent).toContain('Duo');
    tv.unmount();
  });

  it('ties a gender override to the logged substitute, match, and replaced player', async () => {
    const h = await setup();

    // A legacy group-only entry does not authorize any substitute.
    const legacy = entry({ substitutePlayerId: undefined, replacedPlayerId: undefined, substituteGender: undefined });
    expect((await h.publish({ players: emergencyPlayers(), matches: [firstMatch], multiGroupOverrides: [legacy] })).status).toBe(400);

    // Wrong substitute, wrong replaced record, wrong match, or wrong group are rejected.
    for (const bad of [
      entry({ substitutePlayerId: sub2 }),
      entry({ replacedPlayerId: 'p2' }),
      entry({ matchIds: ['unknown'] }),
      entry({ groupId: 'g2' }),
      entry({ substituteGender: 'male' }),
      entry({ kind: 'substitution' }),
    ]) {
      const res = await h.publish({ players: emergencyPlayers(), matches: [firstMatch], multiGroupOverrides: [bad] });
      expect(res.status).toBe(400);
    }

    // The logged match must actually contain the substitute.
    const unrelatedMatch = { ...firstMatch, teamA: ['p1', 'p2'] };
    expect(
      (await h.publish({ players: emergencyPlayers(), matches: [unrelatedMatch], multiGroupOverrides: [entry()] })).status,
    ).toBe(400);

    const replacedStillActive = emergencyPlayers().map((p) => (p.id === 'p1' ? { ...p, active: true } : p));
    expect(
      (await h.publish({ players: replacedStillActive, matches: [firstMatch], multiGroupOverrides: [entry()] })).status,
    ).toBe(400);

    expect((await h.publish({ players: emergencyPlayers(), matches: [firstMatch], multiGroupOverrides: [entry()] })).status).toBe(200);
    const stored = JSON.parse(String(h.tournaments.get('t-gender')?.multi_group_overrides));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      kind: 'gender_substitution',
      substitutePlayerId: sub1,
      replacedPlayerId: 'p1',
      matchIds: ['m1'],
      substituteGender: 'female',
    });
    expect(stored[0].by).toBeTruthy();
    expect(stored[0].by).not.toBe('spoofed-client-name');

    // Later saves keep working from the stored log.
    expect((await h.publish({ players: emergencyPlayers(), matches: [firstMatch] })).status).toBe(200);

    // A second opposite-gender substitute cannot reuse the first override.
    const two = emergencyPlayers([
      { id: sub2, name: 'Bea Reserve', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'female' },
    ]).map((p) => (p.id === 'p2' ? { ...p, active: false } : p));
    const secondMatch = { ...firstMatch, id: 'm2', teamA: [sub1, sub2] };
    expect((await h.publish({ players: two, matches: [secondMatch], multiGroupOverrides: [entry()] })).status).toBe(400);

    // A client cannot rewrite the existing entry to authorize the second substitute.
    expect(
      (
        await h.publish({
          players: two,
          matches: [secondMatch],
          multiGroupOverrides: [entry({ substitutePlayerId: sub2, replacedPlayerId: 'p2', matchIds: ['m1'] })],
        })
      ).status,
    ).toBe(400);

    // Appending a separate entry for the second substitution authorizes it and preserves the first.
    const second = entry({
      matchIds: ['m2'],
      person: 'Bea Reserve',
      substitutePlayerId: sub2,
      replacedPlayerId: 'p2',
    });
    expect(
      (await h.publish({ players: two, matches: [secondMatch], multiGroupOverrides: [entry({ by: 'another' }), second] }))
        .status,
    ).toBe(200);
    const after = JSON.parse(String(h.tournaments.get('t-gender')?.multi_group_overrides));
    expect(after).toHaveLength(2);
    expect(after[0]).toEqual(stored[0]);
    expect(after[1].substitutePlayerId).toBe(sub2);
  });

  it('rejects an emergency substitute when its override cannot fit into the log', async () => {
    const h = await setup();
    expect((await h.publish()).status).toBe(200);
    const full = Array.from({ length: 200 }, (_, i) => ({
      at: '2027-01-02T18:00:00.000Z',
      by: 'Organizer',
      kind: 'round',
      groupId: 'g1',
      roundNumber: 1,
      matchIds: [],
      person: 'Person ' + i,
    }));
    const row = h.tournaments.get('t-gender')!;
    row.multi_group_overrides = JSON.stringify(full);
    const res = await h.publish({ players: emergencyPlayers(), matches: [firstMatch], multiGroupOverrides: [entry()] });
    expect(res.status).toBe(400);
  });

  it('allows a logged substitution between rounds and a later substitution of that substitute', async () => {
    const h = await setup();
    expect(
      (await h.publish({ players: emergencyPlayers(), matches: [], multiGroupOverrides: [entry({ matchIds: [] })] })).status,
    ).toBe(200);

    const h2 = await setup();
    expect((await h2.publish({ players: emergencyPlayers(), matches: [firstMatch], multiGroupOverrides: [entry()] })).status).toBe(200);
    const sub3 = 'sub-2--w3--s1';
    const chained = [
      ...emergencyPlayers().map((p) => (p.id === sub1 ? { ...p, active: false } : p)),
      { id: sub3, name: 'Clara Reserve', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'female' },
    ];
    const chainedMatch = { ...firstMatch, teamA: [sub3, 'p2'] };
    const wrong = entry({ substitutePlayerId: sub3, replacedPlayerId: 'p1', person: 'Clara Reserve' });
    expect((await h2.publish({ players: chained, matches: [chainedMatch], multiGroupOverrides: [wrong] })).status).toBe(400);
    const right = entry({ substitutePlayerId: sub3, replacedPlayerId: sub1, person: 'Clara Reserve' });
    expect((await h2.publish({ players: chained, matches: [chainedMatch], multiGroupOverrides: [right] })).status).toBe(200);
  });

  it('rejects linked entries and cross-group clashes even with an emergency substitution', async () => {
    const h = await setup();
    const groups = [
      { id: 'g1', name: 'Men', courtCount: 1, genderCategory: 'men' },
      { id: 'g2', name: 'Open', courtCount: 1 },
    ];
    const players = [
      ...baseSnapshot().players,
      { id: 'f1', name: 'Ana', groupId: 'g2', active: true, joinedFromRound: 1, gender: 'female' },
    ];
    for (const gender of [undefined, 'male', 'female']) {
      const linked = { id: 'f1__mg1', name: 'Ana', groupId: 'g1', active: true, joinedFromRound: 1, ...(gender ? { gender } : {}) };
      expect((await h.publish({ groups, players: [...players, linked] })).status).toBe(400);
    }

    const clashPlayers = [
      ...emergencyPlayers().filter((p) => p.id !== sub1),
      { id: 'sub-1--f1--p1', name: 'Ana', groupId: 'g1', active: true, joinedFromRound: 1, gender: 'female' },
      { id: 'f1', name: 'Ana', groupId: 'g2', active: true, joinedFromRound: 1, gender: 'female' },
      { id: 'o2', name: 'O2', groupId: 'g2', active: true, joinedFromRound: 1 },
      { id: 'o3', name: 'O3', groupId: 'g2', active: true, joinedFromRound: 1 },
      { id: 'o4', name: 'O4', groupId: 'g2', active: true, joinedFromRound: 1 },
    ];
    const clash = await h.publish({
      groups,
      courts: [
        { number: 1, name: 'Quadra 1', livestreamUrl: null },
        { number: 2, name: 'Quadra 2', livestreamUrl: null },
      ],
      players: clashPlayers,
      matches: [
        { ...firstMatch, teamA: ['sub-1--f1--p1', 'p2'] },
        { ...firstMatch, id: 'm2', groupId: 'g2', courtNumber: 2, teamA: ['f1', 'o2'], teamB: ['o3', 'o4'] },
      ],
      groupRounds: { g1: 1, g2: 1 },
      multiGroupOverrides: [entry({ substitutePlayerId: 'sub-1--f1--p1' })],
    });
    expect(clash.status).toBe(409);
    expect(await clash.json()).toMatchObject({ error: 'multi_group_clash' });
  });
});
