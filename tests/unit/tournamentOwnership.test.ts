import { describe, expect, it } from '@rstest/core';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { onRequestPost as createInvite } from '../../functions/api/organizers/index.ts';
import { onRequestPost as redeemPost } from '../../functions/api/auth/invite/redeem.ts';
import { onRequestGet as listGet, onRequestPost as createPost } from '../../functions/api/tournaments/index.ts';
import { onRequestDelete as deleteTournament } from '../../functions/api/tournaments/[id].ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { Env } from '../../functions/types.ts';

const SIGNING = 'test-session-signing-key-32bytes!!';
const ORIGIN = 'https://example.test';

function envFor(d1: Env['DB']): Env {
  return { DB: d1, SESSION_SIGNING_KEY: SIGNING, SESSION_TTL_SECONDS: '86400' };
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

function cookieFrom(response: Response): string {
  const raw = response.headers.get('Set-Cookie') ?? '';
  const match = /pp_org_session=([^;]+)/.exec(raw);
  return match?.[1] ? `pp_org_session=${match[1]}` : '';
}

describe('tournament ownership and create lifecycle', () => {
  it('lets the owner create, list, and delete a tournament while co-organizers receive 403', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    const boot = await ensurePost({
      request: jsonRequest('/api/organizers/ensure', { slug: 'club-open', title: 'Club Open', ownerName: 'Ana Owner' }),
      env,
    });
    expect(boot.status).toBe(200);
    const ownerCookie = cookieFrom(boot);
    const bootBody = (await boot.json()) as { tournament: { slug: string } };
    const ownerTournament = sqlite.prepare('SELECT id FROM tournaments WHERE slug = ?').get(bootBody.tournament.slug) as { id: string };

    const created = await createPost({
      request: jsonRequest('/api/tournaments', { id: 'club-2', slug: 'club-two', title: 'Club Two' }, ownerCookie),
      env,
    });
    expect(created.status).toBe(201);
    const ownerRow = sqlite
      .prepare(`SELECT role, name, status FROM tournament_organizers WHERE tournament_id = ? AND role = 'owner'`)
      .get('club-2') as { role: string; name: string; status: string };
    expect(ownerRow).toEqual({ role: 'owner', name: 'Ana Owner', status: 'active' });

    const listed = await listGet({
      request: new Request(`${ORIGIN}/api/tournaments`, { headers: { Cookie: ownerCookie } }),
      env,
    });
    const listBody = (await listed.json()) as { tournaments: Array<{ id: string }> };
    expect(listBody.tournaments.some((row) => row.id === 'club-2')).toBe(true);

    const invite = await createInvite({
      request: jsonRequest('/api/organizers', { name: 'Bia Santos', note: '' }, ownerCookie),
      env,
    });
    expect(invite.status).toBe(200);
    const inviteBody = (await invite.json()) as { linkToken: string };
    const redeemed = await redeemPost({
      request: jsonRequest('/api/auth/invite/redeem', { token: inviteBody.linkToken }),
      env,
    });
    expect(redeemed.status).toBe(200);
    const coCookie = cookieFrom(redeemed);

    const coDelete = await deleteTournament({
      request: new Request(`${ORIGIN}/api/tournaments/${ownerTournament.id}`, { method: 'DELETE', headers: { Origin: ORIGIN, Cookie: coCookie } }),
      env,
      params: { id: ownerTournament.id },
    });
    expect(coDelete.status).toBe(403);
    expect(sqlite.prepare('SELECT id FROM tournaments WHERE id = ?').get(ownerTournament.id)).toBeTruthy();

    const ownerDelete = await deleteTournament({
      request: new Request(`${ORIGIN}/api/tournaments/club-2`, { method: 'DELETE', headers: { Origin: ORIGIN, Cookie: ownerCookie } }),
      env,
      params: { id: 'club-2' },
    });
    expect(ownerDelete.status).toBe(200);
    expect(sqlite.prepare('SELECT id FROM tournaments WHERE id = ?').get('club-2')).toBeUndefined();
    expect(sqlite.prepare('SELECT id FROM tournament_organizers WHERE tournament_id = ?').get('club-2')).toBeUndefined();
  });
});
