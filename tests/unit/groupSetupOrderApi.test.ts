import { describe, expect, it } from '@rstest/core';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestPost as createTournamentPost } from '../../functions/api/tournaments/index.ts';
import { onRequestGet as publicTournamentGet } from '../../functions/api/t/[slug].ts';
import { onRequestPut as snapshotPut } from '../../functions/api/t/[slug]/snapshot.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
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

function snapshot(groups: Array<{ id: string; name: string }>, revision: number) {
  return {
    title: 'Setup order',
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

async function readGroups(env: Env, slug: string): Promise<string[]> {
  const response = await publicTournamentGet({
    request: new Request(`${ORIGIN}/api/t/${slug}`),
    env,
    params: { slug },
  });
  expect(response.status).toBe(200);
  const body = (await response.json()) as { groups: Array<{ name: string }>; courts: Array<{ name: string }> };
  expect(body.courts.map((court) => court.name)).toEqual(['Quadra 1', 'Quadra 2', 'Quadra 3']);
  return body.groups.map((group) => group.name);
}

describe('group setup order survives the D1 snapshot round-trip', () => {
  it('returns groups from GET /api/t/:slug in the published setup order, not alphabetically', async () => {
    const { d1 } = createMemoryD1();
    const env = makeEnv(d1);
    const owner = await ensurePost({
      request: jsonReq('POST', '/api/organizers/ensure', { slug: 'owner-home', title: 'Owner Home', ownerName: 'Patrick' }),
      env,
    });
    expect(owner.status).toBe(200);
    const cookie = extractCookies(owner);
    const slug = 'setup-order';
    const created = await createTournamentPost({
      request: jsonReq('POST', '/api/tournaments', { id: slug, slug, title: 'Setup order', format: 'americano' }, cookie),
      env,
    });
    expect(created.status).toBe(201);

    const setupOrder = [
      { id: 'g-intermediario', name: 'Intermediário' },
      { id: 'g-iniciante', name: 'Iniciante' },
      { id: 'g-avancado', name: 'Avançado' },
    ];
    const first = await snapshotPut({
      request: jsonReq('PUT', `/api/t/${slug}/snapshot`, snapshot(setupOrder, 1), cookie),
      env,
      params: { slug },
    });
    expect(first.status).toBe(200);
    expect(await readGroups(env, slug)).toEqual(['Intermediário', 'Iniciante', 'Avançado']);

    // Republishing replaces the group rows and still keeps the published order.
    const reordered = [setupOrder[2]!, setupOrder[0]!, setupOrder[1]!];
    const second = await snapshotPut({
      request: jsonReq('PUT', `/api/t/${slug}/snapshot`, snapshot(reordered, 2), cookie),
      env,
      params: { slug },
    });
    expect(second.status).toBe(200);
    expect(await readGroups(env, slug)).toEqual(['Avançado', 'Intermediário', 'Iniciante']);
  });
});
