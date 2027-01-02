import { describe, expect, it } from '@rstest/core';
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

    // Public load round-trips genderCategory and gender, without leaking override log
    const pub = await loadPublicTournament(db, 'gender-test');
    expect(pub).not.toBeNull();
    const pubGroups = pub?.groups as Array<{ name: string; genderCategory?: string }>;
    const pubPlayers = pub?.players as Array<{ id: string; gender?: string }>;
    expect(pubGroups[0]?.genderCategory).toBe('men');
    expect(pubPlayers.find((p) => p.id === 'p2')?.gender).toBe('male');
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
