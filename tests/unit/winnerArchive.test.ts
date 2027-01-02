import { describe, expect, it } from '@rstest/core';
import type { DatabaseSync } from 'node:sqlite';
import { onRequestPost as adminLogin } from '../../functions/api/admin/session.ts';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestGet as listGet } from '../../functions/api/tournaments/index.ts';
import type { Env } from '../../functions/types.ts';
import {
  applyScore,
  createTournament,
  finishTournament,
  generateRound,
  substitutePlayer,
  voidMatch,
} from '../../src/engine/index.ts';
import { parsePodiumEntries, podiumForTournamentState, type PodiumEntry } from '../../src/lib/podium.ts';
import { mergeOverviewLists, type OverviewTournament } from '../../src/state/tournamentCatalog.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';

const SIGNING = 'test-session-signing-key-32bytes!!';
const ADMIN_SECRET = 'super-admin-secret-value-32bytes!';
const ADMIN_EMAIL = 'admin@example.com';
const ORIGIN = 'https://example.test';

function envFor(d1: Env['DB']): Env {
  return {
    DB: d1,
    SESSION_SIGNING_KEY: SIGNING,
    SUPER_ADMIN_SECRET: ADMIN_SECRET,
    ADMIN_EMAIL: ADMIN_EMAIL,
    SESSION_TTL_SECONDS: '86400',
  };
}

function jsonRequest(path: string, body: unknown, cookie?: string): Request {
  const headers = new Headers({
    'Content-Type': 'application/json',
    Origin: ORIGIN,
  });
  if (cookie) {
    headers.set('Cookie', cookie);
  }
  return new Request(`${ORIGIN}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
}

function cookieFrom(response: Response, name: string): string {
  const raw = response.headers.get('Set-Cookie') ?? '';
  const match = new RegExp(`${name}=([^;]+)`).exec(raw);
  return match?.[1] ? `${name}=${match[1]}` : '';
}

function seedGroupedCompletedMexicano(
  sqlite: DatabaseSync,
  id: string,
  slug: string,
  isTest: 0 | 1,
  status: 'completed' | 'live' | 'archived' = 'completed',
  createdByOrganizerId: string | null = null,
) {
  sqlite
    .prepare(
      `INSERT INTO tournaments (
        id, slug, title, event_date, format, score_unit, score_mode, target_value, status, version, is_test, created_by_organizer_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, slug, `Cup ${id}`, '2026-12-20', 'mexicano', 'games', 'total', 6, status, 1, isTest, createdByOrganizerId, '2026-12-20T10:00:00Z');
  sqlite
    .prepare('INSERT INTO groups (id, tournament_id, name, court_count, color) VALUES (?, ?, ?, ?, ?)')
    .run(`${id}:g1`, id, 'Grupo Ouro', 1, 'amber');
  sqlite
    .prepare('INSERT INTO groups (id, tournament_id, name, court_count, color) VALUES (?, ?, ?, ?, ?)')
    .run(`${id}:g2`, id, 'Grupo Prata', 1, 'teal');

  const players: Array<[string, string, string]> = [
    ['p1', `${id}:g1`, 'Ana Silva'],
    ['p2', `${id}:g1`, 'Bruno Lima'],
    ['p3', `${id}:g1`, 'Carla Souza'],
    ['p4', `${id}:g1`, 'Diego Melo'],
    ['p5', `${id}:g2`, 'Eva Costa'],
    ['p6', `${id}:g2`, 'Fabio Reis'],
    ['p7', `${id}:g2`, 'Gabi Nunes'],
    ['p8', `${id}:g2`, 'Hugo Dias'],
  ];
  for (const [pid, gid, name] of players) {
    sqlite
      .prepare('INSERT INTO players (id, tournament_id, group_id, name, active, joined_from_round) VALUES (?, ?, ?, ?, ?, ?)')
      .run(`${id}:${pid}`, id, gid, name, 1, 1);
  }
  sqlite
    .prepare('INSERT INTO rounds (id, tournament_id, group_id, round_number, pairing_mode, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(`${id}:r1`, id, `${id}:g1`, 1, 'mexicano_ranked', '2026-12-20T10:05:00Z');
  // Valid finished match in g1: Ana & Bruno beat Carla & Diego 5-1
  sqlite
    .prepare(
      `INSERT INTO matches (
        id, tournament_id, group_id, round_number, court_number,
        team_a_p1, team_a_p2, team_b_p1, team_b_p2, score_a, score_b, status, voided
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(`${id}:m1`, id, `${id}:g1`, 1, 1, `${id}:p1`, `${id}:p2`, `${id}:p3`, `${id}:p4`, 5, 1, 'done', 0);
  // Voided match in g1 that would flip standings if not ignored
  sqlite
    .prepare(
      `INSERT INTO matches (
        id, tournament_id, group_id, round_number, court_number,
        team_a_p1, team_a_p2, team_b_p1, team_b_p2, score_a, score_b, status, voided
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(`${id}:m2`, id, `${id}:g1`, 2, 1, `${id}:p3`, `${id}:p4`, `${id}:p1`, `${id}:p2`, 6, 0, 'done', 1);
  // Valid finished match in g2: Eva & Fabio beat Gabi & Hugo 4-2
  sqlite
    .prepare(
      `INSERT INTO matches (
        id, tournament_id, group_id, round_number, court_number,
        team_a_p1, team_a_p2, team_b_p1, team_b_p2, score_a, score_b, status, voided
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(`${id}:m3`, id, `${id}:g2`, 1, 2, `${id}:p5`, `${id}:p6`, `${id}:p7`, `${id}:p8`, 4, 2, 'done', 0);
}

describe('winner archive podium calculation and API', () => {
  it('computes fixed-team Americano podium and honors voided matches and substitutions', () => {
    const created = createTournament({
      format: 'americano',
      americanoVariant: 'team',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      seed: 7,
      courts: [{ number: 1, name: 'Quadra 1' }],
      players: [
        { id: 'p1', name: 'Ana' },
        { id: 'p2', name: 'Bia' },
        { id: 'p3', name: 'Caio' },
        { id: 'p4', name: 'Davi' },
        { id: 'p5', name: 'Eva' },
        { id: 'p6', name: 'Fred' },
      ],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const round1 = generateRound(created.value);
    expect(round1.ok).toBe(true);
    if (!round1.ok) return;
    let state = round1.value.state;
    expect(podiumForTournamentState(state)).toEqual([]);

    // Substitute a player in the unplayed match, then score it.
    const [firstMatch] = state.matches;
    expect(firstMatch).toBeDefined();
    if (!firstMatch) return;
    const sub = substitutePlayer(state, firstMatch.teamA[0], { kind: 'walk_in', name: 'Aline' });
    expect(sub.ok).toBe(true);
    if (!sub.ok) return;
    state = sub.value.state;

    const scored1 = applyScore(state, firstMatch.id, 5, 1);
    expect(scored1.ok).toBe(true);
    if (!scored1.ok) return;
    state = scored1.value;

    // Generate round 2, record a lopsided score, then void it to confirm voided matches are excluded.
    const round2 = generateRound(state);
    expect(round2.ok).toBe(true);
    if (!round2.ok) return;
    state = round2.value.state;
    const secondMatch = state.matches.find((match) => match.roundNumber === 2);
    expect(secondMatch).toBeDefined();
    if (secondMatch) {
      const scored2 = applyScore(state, secondMatch.id, 0, 6);
      expect(scored2.ok).toBe(true);
      if (!scored2.ok) return;
      const voided = voidMatch(scored2.value, secondMatch.id);
      expect(voided.ok).toBe(true);
      if (!voided.ok) return;
      state = voided.value;
    }

    const finished = finishTournament(state);
    expect(finished.ok).toBe(true);
    if (!finished.ok) return;

    const podium = podiumForTournamentState(finished.value);
    expect(podium).toHaveLength(1);
    expect(podium[0]?.groupId).toBeNull();
    expect(podium[0]?.places[0]).toContain('Aline');
    expect(podium[0]?.places.length).toBeGreaterThanOrEqual(2);
    expect(podium[0]?.places.length).toBeLessThanOrEqual(3);
  });

  it('validates and clamps parsed podium entries from remote payloads', () => {
    const parsed = parsePodiumEntries([
      {
        groupId: 'g1',
        groupName: '  Grupo A  ',
        groupColor: 'emerald',
        places: ['  Ana ', 'Bruno', 'Carla', 'Ignored Fourth'],
      },
      {
        groupId: 'g2',
        groupName: 'Grupo B',
        groupColor: 'invalid-color',
        places: [''],
      },
      null,
      'invalid',
    ]);
    expect(parsed).toEqual([
      {
        groupId: 'g1',
        groupName: 'Grupo A',
        groupColor: 'emerald',
        places: ['Ana', 'Bruno', 'Carla'],
      },
    ]);
  });

  it('does not retain stale podium when a reopened local tournament merges over a completed remote copy', () => {
    const remote: OverviewTournament[] = [
      {
        id: 't1',
        slug: 'open-1',
        title: 'Open 1',
        eventDate: '2026-12-20',
        format: 'mexicano',
        status: 'completed',
        playerCount: 4,
        groupCount: 0,
        isTest: false,
        podium: [{ groupId: null, groupName: null, places: ['Ana', 'Bruno', 'Carla'] }],
        local: false,
      },
    ];
    const local: OverviewTournament[] = [
      {
        id: 't1',
        slug: 'open-1',
        title: 'Open 1',
        eventDate: '2026-12-20',
        format: 'mexicano',
        status: 'live',
        playerCount: 4,
        groupCount: 0,
        isTest: false,
        local: true,
      },
    ];
    const merged = mergeOverviewLists(local, remote, false);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.status).toBe('live');
    expect(merged[0]?.podium).toBeUndefined();
  });

  it('returns podiums on GET /api/tournaments only for completed/archived visible tournaments and enforces is_test isolation', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);

    // Boot organizer session on a club tournament.
    const boot = await ensurePost({
      request: jsonRequest('/api/organizers/ensure', { slug: 'club-anchor', title: 'Club Anchor', ownerName: 'Ana Owner' }),
      env,
    });
    expect(boot.status).toBe(200);
    const orgCookie = cookieFrom(boot, 'pp_org_session');
    const ownerRow = sqlite.prepare('SELECT id FROM tournament_organizers LIMIT 1').get() as { id: string };

    // Seed: completed club Mexicano (with voided match), live club Mexicano, legacy completed club without matches, and completed test tournament.
    seedGroupedCompletedMexicano(sqlite, 'club-done', 'club-done-slug', 0, 'completed', ownerRow.id);
    seedGroupedCompletedMexicano(sqlite, 'club-live', 'club-live-slug', 0, 'live', ownerRow.id);
    seedGroupedCompletedMexicano(sqlite, 'test-done', 'test-done-slug', 1, 'completed', ownerRow.id);
    sqlite
      .prepare(
        `INSERT INTO tournaments (
          id, slug, title, event_date, format, score_unit, score_mode, target_value, status, version, is_test, created_by_organizer_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run('club-legacy', 'club-legacy-slug', 'Legacy Empty', '2026-11-10', 'americano', 'games', 'total', 6, 'completed', 1, 0, ownerRow.id, '2026-11-10T10:00:00Z');

    // Organizer GET /api/tournaments sees only is_test = 0 rows.
    const orgRes = await listGet({
      request: new Request(`${ORIGIN}/api/tournaments`, { headers: { Cookie: orgCookie } }),
      env,
    });
    expect(orgRes.status).toBe(200);
    const orgBody = (await orgRes.json()) as {
      tournaments: Array<{ id: string; status: string; isTest: boolean; podium?: PodiumEntry[] }>;
    };

    expect(orgBody.tournaments.some((t) => t.id === 'test-done')).toBe(false);
    expect(orgBody.tournaments.every((t) => t.isTest === false)).toBe(true);

    const doneItem = orgBody.tournaments.find((t) => t.id === 'club-done');
    expect(doneItem?.podium).toHaveLength(2);
    expect(doneItem?.podium?.[0]?.groupName).toBe('Grupo Ouro');
    expect(doneItem?.podium?.[0]?.groupColor).toBe('amber');
    // Voided 6-0 match for Carla & Diego must be ignored, so Ana Silva & Bruno Lima top Grupo Ouro.
    expect(doneItem?.podium?.[0]?.places.slice(0, 2)).toEqual(['Ana Silva', 'Bruno Lima']);
    expect(doneItem?.podium?.[1]?.groupName).toBe('Grupo Prata');
    expect(doneItem?.podium?.[1]?.groupColor).toBe('pine');
    expect(doneItem?.podium?.[1]?.places.slice(0, 2)).toEqual(['Eva Costa', 'Fabio Reis']);

    const liveItem = orgBody.tournaments.find((t) => t.id === 'club-live');
    expect(liveItem?.podium).toBeUndefined();

    const legacyItem = orgBody.tournaments.find((t) => t.id === 'club-legacy');
    expect(legacyItem?.status).toBe('completed');
    expect(legacyItem?.podium).toBeUndefined();

    // Admin sees both club and test completed podiums.
    const login = await adminLogin({
      request: jsonRequest('/api/admin/session', { email: ADMIN_EMAIL, password: ADMIN_SECRET }),
      env,
    });
    const adminCookie = cookieFrom(login, 'pp_admin_session');
    const adminRes = await listGet({
      request: new Request(`${ORIGIN}/api/tournaments`, { headers: { Cookie: adminCookie } }),
      env,
    });
    expect(adminRes.status).toBe(200);
    const adminBody = (await adminRes.json()) as {
      tournaments: Array<{ id: string; isTest: boolean; podium?: PodiumEntry[] }>;
    };
    const testDone = adminBody.tournaments.find((t) => t.id === 'test-done');
    expect(testDone?.isTest).toBe(true);
    expect(testDone?.podium).toHaveLength(2);
  });
});
