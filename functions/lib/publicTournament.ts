import { sanitizeStoredGroupColor } from './groupColors.ts';
import { queryAll, queryFirst } from './d1.ts';
import { TEST_KEY_HEADER, canViewPrivateTest, loadPrivateTestBySlug } from './privateTest.ts';
import { applySecurityHeaders } from './headers.ts';
import { loadActivePublicSponsors, sponsorEtagFingerprint, type PublicSponsorPayload } from './sponsors.ts';
import { parseScheduleDaysFromDb } from '../../src/lib/scheduleDays.ts';
import { parseScheduleOverridesFromDb } from '../../src/lib/scheduleOverrides.ts';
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
  schedule_days?: string | null;
  schedule_overrides?: string | null;
  status: string;
  version: number;
}

interface GroupRow {
  id: string;
  name: string;
  color: string | null;
  court_priorities: string | null;
  gender_category?: string | null;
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
  voided: number;
  stage: string | null;
  placement_rank: number | null;
  finish_seq?: number | null;
}

interface RoundRow {
  group_id: string | null;
  round_number: number;
  pairing_mode: string;
}


const MATCH_COLUMNS =
  'id, group_id, round_number, court_number, team_a_p1, team_a_p2, team_b_p1, team_b_p2, score_a, score_b, status, voided, stage, placement_rank';

async function loadGroupRows(db: D1Database, tournamentId: string): Promise<GroupRow[]> {
  try {
    return await queryAll<GroupRow>(
      db,
      'SELECT id, name, color, court_priorities, gender_category FROM groups WHERE tournament_id = ? ORDER BY rowid ASC',
      [tournamentId],
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/no such column:\s*gender_category/i.test(msg)) {
      return await queryAll<GroupRow>(
        db,
        'SELECT id, name, color, court_priorities FROM groups WHERE tournament_id = ? ORDER BY rowid ASC',
        [tournamentId],
      );
    }
    throw err;
  }
}

async function loadPlayerRows(db: D1Database, tournamentId: string): Promise<PlayerRow[]> {
  // Player gender is private to the organizer and is never selected for public or TV views.
  return await queryAll<PlayerRow>(
    db,
    'SELECT id, name, group_id, active, joined_from_round FROM players WHERE tournament_id = ? ORDER BY rowid ASC',
    [tournamentId],
  );
}

/** Loads match rows including finish_seq; falls back when migration 0013 is not applied yet. */
async function loadMatchRows(db: D1Database, tournamentId: string): Promise<MatchRow[]> {
  const tail = ' FROM matches WHERE tournament_id = ? ORDER BY round_number ASC, court_number ASC';
  try {
    return await queryAll<MatchRow>(db, `SELECT ${MATCH_COLUMNS}, finish_seq${tail}`, [tournamentId]);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error ?? '');
    if (/no such column:\s*finish_seq/i.test(msg)) {
      return queryAll<MatchRow>(db, `SELECT ${MATCH_COLUMNS}${tail}`, [tournamentId]);
    }
    throw error;
  }
}

const KNOCKOUT_STAGES = new Set([
  'round_of_32',
  'round_of_16',
  'quarterfinal',
  'semifinal',
  'third_place',
  'final',
  'placement',
]);

function unscopeId(tournamentId: string, rawId: string): string {
  const prefix = `${tournamentId}__`;
  return rawId.startsWith(prefix) && rawId.length > prefix.length ? rawId.slice(prefix.length) : rawId;
}

function unscopeNullableId(tournamentId: string, rawId: string | null): string | null {
  return rawId === null ? null : unscopeId(tournamentId, rawId);
}

function deriveFormatDetails(format: string, rounds: RoundRow[]): {
  americanoVariant?: 'team' | 'individual' | 'mixed';
  mexicanoOption?: 'ranked' | 'random' | 'rematch_avoidance' | 'balanced' | 'court_priority' | 'super8' | 'super_mexicano' | 'team';
  useElo?: boolean;
} {
  const mode = rounds[0]?.pairing_mode ?? '';
  if (format === 'americano') {
    if (mode === 'americano_individual') return { americanoVariant: 'individual' };
    if (mode === 'americano_mixed') return { americanoVariant: 'mixed' };
    if (mode === 'americano_team') return { americanoVariant: 'team' };
    return {};
  }
  if (format === 'mexicano') {
    if (mode === 'mexicano_elo') return { mexicanoOption: 'ranked', useElo: true };
    if (mode === 'mexicano_random') return { mexicanoOption: 'random' };
    if (mode === 'mexicano_rematch_avoidance') return { mexicanoOption: 'rematch_avoidance' };
    if (mode === 'mexicano_balanced') return { mexicanoOption: 'balanced' };
    if (mode === 'mexicano_court_priority') return { mexicanoOption: 'court_priority' };
    if (mode === 'mexicano_super8') return { mexicanoOption: 'super8' };
    if (mode === 'mexicano_super_mexicano') return { mexicanoOption: 'super_mexicano' };
    if (mode === 'mexicano_team') return { mexicanoOption: 'team' };
    if (mode === 'mexicano_ranked') return { mexicanoOption: 'ranked' };
  }
  return {};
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

function quotedEtag(version: number, sponsorFingerprint = ''): string {
  return sponsorFingerprint ? `"${version}-s${sponsorFingerprint}"` : `"${version}"`;
}

/** Spectator GET /api/t/:slug serves public pre-start drafts (metadata only) and active/completed/archived tournaments. */
const PUBLIC_SPECTATOR_STATUSES = ['draft', 'live', 'completed', 'archived'] as const;

function ifNoneMatchHits(header: string | null, version: number, sponsorFingerprint = ''): boolean {
  if (!header) {
    return false;
  }
  const expected = quotedEtag(version, sponsorFingerprint);
  const bare = sponsorFingerprint ? `${version}-s${sponsorFingerprint}` : String(version);
  return header
    .split(',')
    .map((part) => part.trim())
    .some((part) => part === expected || part === `W/${expected}` || part === bare);
}

export async function loadPublicTournament(
  db: D1Database,
  slug: string,
  privateAccess = false,
): Promise<Record<string, unknown> | null> {
  // Authorized viewers of a private test tournament may read it in any status (draft included).
  const loadRow = async (withScheduleDays: boolean, withScheduleOverrides: boolean): Promise<TournamentRow | null> => {
    const extras = [
      ...(withScheduleDays ? ['schedule_days'] : []),
      ...(withScheduleOverrides ? ['schedule_overrides'] : []),
    ];
    const cols = [
      'id', 'slug', 'title', 'event_date', 'format', 'score_unit', 'score_mode', 'target_value',
      'start_time', 'end_time', ...extras, 'status', 'version',
    ].join(', ');
    return privateAccess
      ? queryFirst<TournamentRow>(db, `SELECT ${cols} FROM tournaments WHERE is_private_test = ? AND slug = ?`, [1, slug])
      : queryFirst<TournamentRow>(
          db,
          `SELECT ${cols} FROM tournaments WHERE is_test = ? AND is_private_test = ? AND slug = ? AND status IN (?, ?, ?, ?)`,
          [0, 0, slug, ...PUBLIC_SPECTATOR_STATUSES],
        );
  };
  let tournament: TournamentRow | null;
  try {
    tournament = await loadRow(true, true);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error ?? '');
    if (/no such column:\s*schedule_overrides/i.test(msg)) {
      try {
        tournament = await loadRow(true, false);
      } catch (innerError) {
        const innerMsg = innerError instanceof Error ? innerError.message : String(innerError ?? '');
        if (/no such column:\s*schedule_days/i.test(innerMsg)) {
          tournament = await loadRow(false, false);
        } else {
          throw innerError;
        }
      }
    } else if (/no such column:\s*schedule_days/i.test(msg)) {
      tournament = await loadRow(false, false);
    } else {
      throw error;
    }
  }
  if (!tournament) {
    return null;
  }

  const normalizedStatus =
    tournament.status === 'live' || tournament.status === 'completed' || tournament.status === 'archived'
      ? tournament.status
      : 'draft';
  const isPublicDraft = !privateAccess && normalizedStatus === 'draft';

  const [groups, courts, players, matches, rounds, sponsors] = await Promise.all([
    loadGroupRows(db, tournament.id),
    queryAll<CourtRow>(db, 'SELECT position, name, livestream_url FROM courts WHERE tournament_id = ? ORDER BY position ASC', [tournament.id]),
    loadPlayerRows(db, tournament.id),
    isPublicDraft ? Promise.resolve<MatchRow[]>([]) : loadMatchRows(db, tournament.id),
    queryAll<RoundRow>(db, 'SELECT group_id, round_number, pairing_mode FROM rounds WHERE tournament_id = ? ORDER BY round_number DESC', [tournament.id]),
    loadActivePublicSponsors(db, tournament.id, privateAccess),
  ]);

  const groupRounds: Record<string, number> = isPublicDraft ? {} : { '': 0 };
  if (!isPublicDraft) {
    for (const round of rounds) {
      const key = unscopeNullableId(tournament.id, round.group_id) ?? '';
      groupRounds[key] = Math.max(groupRounds[key] ?? 0, round.round_number);
    }
    for (const match of matches) {
      const key = unscopeNullableId(tournament.id, match.group_id) ?? '';
      groupRounds[key] = Math.max(groupRounds[key] ?? 0, match.round_number);
    }
  }

  const courtPriorities: Record<string, number[]> = {};
  for (const group of groups) {
    if (!group.court_priorities) continue;
    try {
      const parsed: unknown = JSON.parse(group.court_priorities);
      if (!Array.isArray(parsed)) continue;
      const seen = new Set<number>();
      const list: number[] = [];
      for (const entry of parsed.slice(0, 32)) {
        if (typeof entry === 'number' && Number.isInteger(entry) && entry >= 1 && entry <= 32 && !seen.has(entry)) {
          seen.add(entry);
          list.push(entry);
        }
      }
      if (list.length > 0) {
        courtPriorities[unscopeId(tournament.id, group.id)] = list;
      }
    } catch {
      // Ignore malformed stored JSON on legacy/corrupted rows.
    }
  }

  const formatDetails = deriveFormatDetails(tournament.format, rounds);
  const scheduleDays = parseScheduleDaysFromDb(tournament.schedule_days);
  const scheduleOverrides = parseScheduleOverridesFromDb(tournament.schedule_overrides);

  return {
    slug: tournament.slug,
    title: tournament.title,
    eventDate: tournament.event_date,
    format: tournament.format === 'mexicano' ? 'mexicano' : 'americano',
    status: normalizedStatus,
    version: tournament.version,
    scoreUnit: tournament.score_unit === 'points' ? 'points' : 'games',
    scoreMode: tournament.score_mode === 'target' ? 'target' : 'total',
    targetValue: tournament.target_value,
    ...formatDetails,
    startTime: tournament.start_time,
    endTime: tournament.end_time,
    ...(scheduleDays.length >= 2 ? { scheduleDays } : {}),
    ...(scheduleOverrides.length > 0 ? { scheduleOverrides } : {}),
    groups: groups.map((group) => {
      const color = sanitizeStoredGroupColor(group.color);
      const genderCategory =
        group.gender_category === 'men' || group.gender_category === 'women' || group.gender_category === 'mixed'
          ? group.gender_category
          : undefined;
      return {
        id: unscopeId(tournament.id, group.id),
        name: group.name,
        ...(color ? { color } : {}),
        ...(genderCategory ? { genderCategory } : {}),
      };
    }),
    courts: courts.map((court) => {
      if (isPublicDraft) {
        return {
          number: court.position,
          name: court.name,
          livestreamUrl: null,
        };
      }
      const checked = validateLivestreamUrl(court.livestream_url);
      return {
        number: court.position,
        name: court.name,
        livestreamUrl: checked.ok ? checked.url : null,
      };
    }),
    players: players.map((player) => ({
      id: unscopeId(tournament.id, player.id),
      name: player.name,
      groupId: unscopeNullableId(tournament.id, player.group_id),
      active: player.active === 1,
      joinedFromRound: player.joined_from_round,
    })),
    matches: isPublicDraft
      ? []
      : matches.map((match) => {
          const mapped: Record<string, unknown> = {
            id: unscopeId(tournament.id, match.id),
            groupId: unscopeNullableId(tournament.id, match.group_id),
            roundNumber: match.round_number,
            courtNumber: match.court_number,
            teamA: [unscopeId(tournament.id, match.team_a_p1), unscopeId(tournament.id, match.team_a_p2)],
            teamB: [unscopeId(tournament.id, match.team_b_p1), unscopeId(tournament.id, match.team_b_p2)],
            scoreA: match.score_a,
            scoreB: match.score_b,
            status: match.status === 'live' || match.status === 'done' ? match.status : 'scheduled',
          };
          if (match.voided === 1) {
            mapped.voided = true;
          }
          if (match.stage && KNOCKOUT_STAGES.has(match.stage)) {
            mapped.stage = match.stage;
          }
          if (typeof match.placement_rank === 'number' && Number.isInteger(match.placement_rank) && match.placement_rank >= 1) {
            mapped.placementRank = match.placement_rank;
          }
          if (typeof match.finish_seq === 'number' && Number.isInteger(match.finish_seq) && match.finish_seq >= 1) {
            mapped.finishSeq = match.finish_seq;
          }
          return mapped;
        }),
    groupRounds,
    ...(Object.keys(courtPriorities).length > 0 ? { courtPriorities } : {}),
    ...(sponsors.length > 0 ? { sponsors } : {}),
  };
}

function sponsorFingerprintOf(payload: Record<string, unknown>): string {
  const raw = payload.sponsors;
  return Array.isArray(raw) ? sponsorEtagFingerprint(raw as PublicSponsorPayload[]) : '';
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
      const fp = sponsorFingerprintOf(privatePayload);
      const privateEtag = quotedEtag(privatePayload.version, fp);
      if (ifNoneMatchHits(ifNoneMatch, privatePayload.version, fp)) {
        return jsonWithEtag(null, 304, privateEtag, 'no-store');
      }
      return jsonWithEtag(privatePayload, 200, privateEtag, 'no-store');
    }
    const payload = await loadPublicTournament(env.DB, slug);
    if (!payload || typeof payload.version !== 'number') {
      return notFound();
    }
    const fp = sponsorFingerprintOf(payload);
    const etag = quotedEtag(payload.version, fp);
    if (ifNoneMatchHits(ifNoneMatch, payload.version, fp)) {
      return jsonWithEtag(null, 304, etag, 'public, max-age=0, must-revalidate');
    }
    return jsonWithEtag(payload, 200, etag, 'public, max-age=0, must-revalidate');
  } catch {
    return unavailable();
  }
}
