import { queryAll, queryFirst } from './d1.ts';
import { TEST_KEY_HEADER, canViewPrivateTest, loadPrivateTestBySlug } from './privateTest.ts';
import { applySecurityHeaders } from './headers.ts';
import { isValidSlug, validateLivestreamUrl } from './validation.ts';
import type { D1Database, Env } from '../types.ts';

interface TournamentRow {
  id: string;
  slug: string;
  title: string;
  event_date: string;
  format: string;
  score_unit: string;
  score_mode: string;
  target_value: number;
  start_time: string | null;
  end_time: string | null;
  status: string;
  version: number;
}

interface GroupRow {
  id: string;
  name: string;
}

interface CourtRow {
  position: number;
  name: string;
  livestream_url: string | null;
}

interface PlayerRow {
  id: string;
  name: string;
  group_id: string | null;
  active: number;
  joined_from_round: number;
}

interface MatchRow {
  id: string;
  group_id: string | null;
  round_number: number;
  court_number: number;
  team_a_p1: string;
  team_a_p2: string;
  team_b_p1: string;
  team_b_p2: string;
  score_a: number | null;
  score_b: number | null;
  status: string;
}

interface RoundRow {
  group_id: string | null;
  round_number: number;
}

function jsonWithEtag(body: unknown, status: number, etag: string | null, cacheControl: string): Response {
  const headers = applySecurityHeaders(new Headers());
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', cacheControl);
  if (etag) {
    headers.set('ETag', etag);
  }
  return new Response(status === 304 ? null : JSON.stringify(body), { status, headers });
}

function notFound(): Response {
  return jsonWithEtag({ error: 'not_found' }, 404, null, 'no-store');
}

function badRequest(): Response {
  return jsonWithEtag({ error: 'invalid_request' }, 400, null, 'no-store');
}

function unavailable(): Response {
  return jsonWithEtag({ error: 'unavailable' }, 503, null, 'no-store');
}

function quotedEtag(version: number): string {
  return `"${version}"`;
}

/** Spectator GET /api/t/:slug may return only non-draft schema statuses. */
const PUBLIC_SPECTATOR_STATUSES = ['live', 'completed', 'archived'] as const;

function ifNoneMatchHits(header: string | null, version: number): boolean {
  if (!header) {
    return false;
  }
  const expected = quotedEtag(version);
  return header
    .split(',')
    .map((part) => part.trim())
    .some((part) => part === expected || part === `W/${expected}` || part === String(version));
}

export async function loadPublicTournament(
  db: D1Database,
  slug: string,
  privateAccess = false,
): Promise<Record<string, unknown> | null> {
  // Authorized viewers of a private test tournament may read it in any status (draft included).
  const tournament = privateAccess
    ? await queryFirst<TournamentRow>(
        db,
        `SELECT id, slug, title, event_date, format, score_unit, score_mode, target_value, start_time, end_time, status, version
         FROM tournaments
         WHERE is_private_test = ? AND slug = ?`,
        [1, slug],
      )
    : await queryFirst<TournamentRow>(
        db,
        `SELECT id, slug, title, event_date, format, score_unit, score_mode, target_value, start_time, end_time, status, version
         FROM tournaments
         WHERE is_test = ? AND is_private_test = ? AND slug = ? AND status IN (?, ?, ?)`,
        [0, 0, slug, ...PUBLIC_SPECTATOR_STATUSES],
      );
  if (!tournament) {
    return null;
  }

  const [groups, courts, players, matches, rounds] = await Promise.all([
    queryAll<GroupRow>(db, 'SELECT id, name FROM groups WHERE tournament_id = ? ORDER BY name ASC', [tournament.id]),
    queryAll<CourtRow>(db, 'SELECT position, name, livestream_url FROM courts WHERE tournament_id = ? ORDER BY position ASC', [tournament.id]),
    queryAll<PlayerRow>(
      db,
      'SELECT id, name, group_id, active, joined_from_round FROM players WHERE tournament_id = ? ORDER BY name ASC',
      [tournament.id],
    ),
    queryAll<MatchRow>(
      db,
      `SELECT id, group_id, round_number, court_number, team_a_p1, team_a_p2, team_b_p1, team_b_p2, score_a, score_b, status
       FROM matches WHERE tournament_id = ? ORDER BY round_number ASC, court_number ASC`,
      [tournament.id],
    ),
    queryAll<RoundRow>(db, 'SELECT group_id, round_number FROM rounds WHERE tournament_id = ?', [tournament.id]),
  ]);

  const groupRounds: Record<string, number> = { '': 0 };
  for (const round of rounds) {
    const key = round.group_id ?? '';
    groupRounds[key] = Math.max(groupRounds[key] ?? 0, round.round_number);
  }
  for (const match of matches) {
    const key = match.group_id ?? '';
    groupRounds[key] = Math.max(groupRounds[key] ?? 0, match.round_number);
  }

  return {
    slug: tournament.slug,
    title: tournament.title,
    eventDate: tournament.event_date,
    format: tournament.format === 'mexicano' ? 'mexicano' : 'americano',
    status:
      tournament.status === 'live' || tournament.status === 'completed' || tournament.status === 'archived' ? tournament.status : 'draft',
    version: tournament.version,
    scoreUnit: tournament.score_unit === 'points' ? 'points' : 'games',
    scoreMode: tournament.score_mode === 'target' ? 'target' : 'total',
    targetValue: tournament.target_value,
    startTime: tournament.start_time,
    endTime: tournament.end_time,
    groups: groups.map((group) => ({ id: group.id, name: group.name })),
    courts: courts.map((court) => {
      const checked = validateLivestreamUrl(court.livestream_url);
      return {
        number: court.position,
        name: court.name,
        livestreamUrl: checked.ok ? checked.url : null,
      };
    }),
    players: players.map((player) => ({
      id: player.id,
      name: player.name,
      groupId: player.group_id,
      active: player.active === 1,
      joinedFromRound: player.joined_from_round,
    })),
    matches: matches.map((match) => ({
      id: match.id,
      groupId: match.group_id,
      roundNumber: match.round_number,
      courtNumber: match.court_number,
      teamA: [match.team_a_p1, match.team_a_p2],
      teamB: [match.team_b_p1, match.team_b_p2],
      scoreA: match.score_a,
      scoreB: match.score_b,
      status: match.status === 'live' || match.status === 'done' ? match.status : 'scheduled',
    })),
    groupRounds,
  };
}

export async function buildPublicTournamentResponse(
  env: Env,
  slug: string,
  ifNoneMatch: string | null,
  request?: Request,
  now = new Date(),
): Promise<Response> {
  if (!isValidSlug(slug)) {
    return badRequest();
  }
  if (!env.DB) {
    return unavailable();
  }
  try {
    const privateRow = await loadPrivateTestBySlug(env.DB, slug);
    if (privateRow && privateRow.is_private_test === 1) {
      const allowed = request
        ? await canViewPrivateTest(env, request, privateRow, request.headers.get(TEST_KEY_HEADER), now)
        : false;
      if (!allowed) {
        return notFound();
      }
      const privatePayload = await loadPublicTournament(env.DB, slug, true);
      if (!privatePayload || typeof privatePayload.version !== 'number') {
        return notFound();
      }
      const privateEtag = quotedEtag(privatePayload.version);
      if (ifNoneMatchHits(ifNoneMatch, privatePayload.version)) {
        return jsonWithEtag(null, 304, privateEtag, 'no-store');
      }
      return jsonWithEtag(privatePayload, 200, privateEtag, 'no-store');
    }
    const payload = await loadPublicTournament(env.DB, slug);
    if (!payload || typeof payload.version !== 'number') {
      return notFound();
    }
    const etag = quotedEtag(payload.version);
    if (ifNoneMatchHits(ifNoneMatch, payload.version)) {
      return jsonWithEtag(null, 304, etag, 'public, max-age=0, must-revalidate');
    }
    return jsonWithEtag(payload, 200, etag, 'public, max-age=0, must-revalidate');
  } catch {
    return unavailable();
  }
}
