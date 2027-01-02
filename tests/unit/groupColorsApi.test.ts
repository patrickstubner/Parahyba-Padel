import { describe, expect, it } from '@rstest/core';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestPost as createTournamentPost } from '../../functions/api/tournaments/index.ts';
import { onRequestGet as publicTournamentGet } from '../../functions/api/t/[slug].ts';
import { onRequestPut as snapshotPut } from '../../functions/api/t/[slug]/snapshot.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import { storedTournamentFromPublic, parsePublicTournament } from '../../src/lib/publicTournament.ts';
import type { Env } from '../../functions/types.ts';

const ORIGIN = 'https://example.test';

function makeEnv(d1: Env['DB']): Env {
  return {
    DB: d1,
    SESSION_SIGNING_KEY: 'test-session-signing-key-32bytes!!',
    SESSION_TTL_SECONDS: '86400',
    SUPER_ADMIN_SECRET: 'super-admin-test-secret-32bytes!!',
    ADMIN_EMAIL: 'admin@parahyba.test',
    ADMIN_PASSWORD: 'super-admin-test-secret-32bytes!!',
  };
}

function jsonReq(method: 'POST' | 'PUT', path: string, body: unknown, cookie?: string): Request {
  const headers = new Headers({ 'Content-Type': 'application/json', Origin: ORIGIN });
  if (cookie) headers.set('Cookie', cookie);
  return new Request(`${ORIGIN}${path}`, { method, headers, body: JSON.stringify(body) });
}

function extractCookies(response: Response): string {
  const raw = response.headers.get('Set-Cookie') ?? '';
  return raw
    .split(/,(?=\s*[a-zA-Z0-9_-]+=)/)
    .map((segment) => segment.trim().split(';')[0] ?? '')
    .filter(Boolean)
    .join('; ');
}

function snapshot(groups: Array<{ id: string; name: string; color?: unknown }>, revision: number) {
  return {
    title: 'Group colors',
    eventDate: '2026-12-27',
    format: 'americano',
    status: 'live',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    startTime: '18:00',
    endTime: '21:00',
    revision,
    pairingMode: 'americano_team',
    groups: groups.map((group) => ({ ...group, courtCount: 1 })),
    courts: [
      { number: 1, name: 'Quadra 1', livestreamUrl: null },
      { number: 2, name: 'Quadra 2', livestreamUrl: null },
      { number: 3, name: 'Quadra 3', livestreamUrl: null },
    ],
    players: groups.flatMap((group, groupIndex) =>
      [0, 1, 2, 3].map((offset) => ({
        id: `p${groupIndex * 4 + offset + 1}`,
        name: `Player ${groupIndex * 4 + offset + 1}`,
        groupId: group.id,
        active: true,
        joinedFromRound: 1,
      })),
    ),
    matches: groups.map((group, index) => ({
      id: `m${index + 1}`,
      groupId: group.id,
      roundNumber: 1,
      courtNumber: index + 1,
      teamA: [`p${index * 4 + 1}`, `p${index * 4 + 2}`],
      teamB: [`p${index * 4 + 3}`, `p${index * 4 + 4}`],
      scoreA: 0,
      scoreB: 0,
      status: 'scheduled',
    })),
    groupRounds: Object.fromEntries(groups.map((group) => [group.id, 1])),
  };
}

async function setup(slug: string) {
  const { d1, sqlite } = createMemoryD1() as { d1: Env['DB']; sqlite?: unknown };
  const env = makeEnv(d1);
  const owner = await ensurePost({
    request: jsonReq('POST', '/api/organizers/ensure', { slug: 'owner-home', title: 'Owner Home', ownerName: 'Patrick' }),
    env,
  });
  expect(owner.status).toBe(200);
  const cookie = extractCookies(owner);
  const created = await createTournamentPost({
    request: jsonReq('POST', '/api/tournaments', { id: slug, slug, title: 'Group colors', format: 'americano' }, cookie),
    env,
  });
  expect(created.status).toBe(201);
  return { env, cookie, sqlite };
}

async function publish(env: Env, cookie: string, slug: string, groups: Array<{ id: string; name: string; color?: unknown }>, revision: number) {
  return snapshotPut({ request: jsonReq('PUT', `/api/t/${slug}/snapshot`, snapshot(groups, revision), cookie), env, params: { slug } });
}

async function readPublic(env: Env, slug: string) {
  const response = await publicTournamentGet({ request: new Request(`${ORIGIN}/api/t/${slug}`), env, params: { slug } });
  expect(response.status).toBe(200);
  return (await response.json()) as { groups: Array<{ id: string; name: string; color?: string }> };
}

describe('group colors in D1 snapshots', () => {
  it('stores palette colors and returns them from the public endpoint', async () => {
    const slug = 'group-colors';
    const { env, cookie } = await setup(slug);
    const put = await publish(
      env,
      cookie,
      slug,
      [
        { id: 'g1', name: 'Iniciante', color: 'rose' },
        { id: 'g2', name: 'Intermediário', color: 'teal' },
        { id: 'g3', name: 'Avançado', color: '#ff0000; background:url(x)' },
      ],
      1,
    );
    expect(put.status).toBe(200);
    const body = await readPublic(env, slug);
    expect(body.groups.map((group) => group.color)).toEqual(['raspberry', 'pine', undefined]);

    const payload = parsePublicTournament(body);
    expect(payload).not.toBeNull();
    const stored = storedTournamentFromPublic(payload!);
    // The invalid/missing color falls back deterministically by group position.
    expect(stored.engine.groups.map((group) => group.color)).toEqual(['raspberry', 'pine', 'violet']);
  });

  it('returns older rows without a color and clients assign deterministic fallback colors', async () => {
    const slug = 'group-colors-old';
    const { env, cookie } = await setup(slug);
    const put = await publish(env, cookie, slug, [{ id: 'g1', name: 'A' }, { id: 'g2', name: 'B' }, { id: 'g3', name: 'C' }], 1);
    expect(put.status).toBe(200);
    const body = await readPublic(env, slug);
    expect(body.groups.every((group) => group.color === undefined)).toBe(true);
    const stored = storedTournamentFromPublic(parsePublicTournament(body)!);
    expect(stored.engine.groups.map((group) => group.color)).toEqual(['emerald', 'sky', 'violet']);
  });

  it('replaces colors when the snapshot is republished', async () => {
    const slug = 'group-colors-update';
    const { env, cookie } = await setup(slug);
    expect((await publish(env, cookie, slug, [{ id: 'g1', name: 'A', color: 'rose' }], 1)).status).toBe(200);
    expect((await publish(env, cookie, slug, [{ id: 'g1', name: 'A', color: 'gold' }], 2)).status).toBe(200);
    expect((await readPublic(env, slug)).groups.map((group) => group.color)).toEqual(['gold']);
  });

  it('maps retired colors already stored in D1 when reading, without rewriting the database', async () => {
    const slug = 'group-colors-retired';
    const { env, cookie, sqlite } = await setup(slug);
    const db = sqlite as {
      prepare(sql: string): {
        run(...args: unknown[]): unknown;
        all(...args: unknown[]): unknown[];
      };
    };
    const old = ['rose', 'coral', 'indigo', 'teal', 'gold', 'denim'];
    const groups = old.map((_, index) => ({ id: 'g' + (index + 1), name: 'Group ' + (index + 1), color: 'amber' }));
    expect((await publish(env, cookie, slug, groups, 1)).status).toBe(200);
    old.forEach((color, index) => {
      db.prepare('UPDATE groups SET color = ? WHERE tournament_id = ? AND name = ?').run(color, slug, 'Group ' + (index + 1));
    });
    const body = await readPublic(env, slug);
    expect(body.groups.map((group) => group.color)).toEqual(['raspberry', 'rust', 'purple', 'pine', 'gold', 'denim']);
    const rows = () => db.prepare('SELECT color FROM groups WHERE tournament_id = ? ORDER BY rowid').all(slug) as Array<{ color: string | null }>;
    expect(rows().map((row) => row.color)).toEqual(old);

    const incoming = [
      'rose', 'coral', 'indigo', 'teal', 'moss', '__proto__',
    ].map((color, index) => ({ id: 'g' + (index + 1), name: 'Group ' + (index + 1), color }));
    expect((await publish(env, cookie, slug, incoming, 2)).status).toBe(200);
    expect(rows().map((row) => row.color)).toEqual(['raspberry', 'rust', 'purple', 'pine', 'moss', null]);
  });
});
