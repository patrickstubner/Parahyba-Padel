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

    const coCreate = await createPost({
      request: jsonRequest('/api/tournaments', { id: 'club-3', slug: 'club-three', title: 'Club Three' }, coCookie),
      env,
    });
    expect(coCreate.status).toBe(403);
    expect(sqlite.prepare('SELECT id FROM tournaments WHERE id = ?').get('club-3')).toBeUndefined();
  });

  it('never authorizes list or delete by display name across owners or co-organizers', async () => {
    const { d1, sqlite } = createMemoryD1();
    const env = envFor(d1);
    const first = await ensurePost({
      request: jsonRequest('/api/organizers/ensure', { slug: 'club-a', title: 'Club A', ownerName: 'Joao' }),
      env,
    });
    const second = await ensurePost({
      request: jsonRequest('/api/organizers/ensure', { slug: 'club-b', title: 'Club B', ownerName: 'joao' }),
      env,
    });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const owner1 = cookieFrom(first);
    const owner2 = cookieFrom(second);
    const clubA = sqlite.prepare('SELECT id FROM tournaments WHERE slug = ?').get('club-a') as { id: string };
    const clubB = sqlite.prepare('SELECT id FROM tournaments WHERE slug = ?').get('club-b') as { id: string };

    const created = await createPost({
      request: jsonRequest('/api/tournaments', { id: 'club-a-2', slug: 'club-a-two', title: 'Club A Two' }, owner1),
      env,
    });
    expect(created.status).toBe(201);
    const createdBy = sqlite.prepare('SELECT created_by_organizer_id FROM tournaments WHERE id = ?').get('club-a-2') as {
      created_by_organizer_id: string;
    };
    const owner1Id = sqlite.prepare(`SELECT id FROM tournament_organizers WHERE tournament_id = ? AND role = 'owner'`).get(clubA.id) as {
      id: string;
    };
    expect(createdBy.created_by_organizer_id).toBe(owner1Id.id);

    const list1 = await listGet({
      request: new Request(`${ORIGIN}/api/tournaments`, { headers: { Cookie: owner1 } }),
      env,
    });
    const list1Body = (await list1.json()) as { tournaments: Array<{ id: string }> };
    expect(list1Body.tournaments.map((row) => row.id).sort()).toEqual([clubA.id, 'club-a-2'].sort());

    const list2 = await listGet({
      request: new Request(`${ORIGIN}/api/tournaments`, { headers: { Cookie: owner2 } }),
      env,
    });
    const list2Body = (await list2.json()) as { tournaments: Array<{ id: string }> };
    expect(list2Body.tournaments.map((row) => row.id)).toEqual([clubB.id]);

    const steal = await deleteTournament({
      request: new Request(`${ORIGIN}/api/tournaments/${clubB.id}`, { method: 'DELETE', headers: { Origin: ORIGIN, Cookie: owner1 } }),
      env,
      params: { id: clubB.id },
    });
    expect(steal.status).toBe(404);
    expect(sqlite.prepare('SELECT id FROM tournaments WHERE id = ?').get(clubB.id)).toBeTruthy();

    const invite = await createInvite({
      request: jsonRequest('/api/organizers', { name: 'Joao', note: '' }, owner2),
      env,
    });
    expect(invite.status).toBe(200);
    const inviteBody = (await invite.json()) as { linkToken: string };
    const redeemed = await redeemPost({
      request: jsonRequest('/api/auth/invite/redeem', { token: inviteBody.linkToken }),
      env,
    });
    const coCookie = cookieFrom(redeemed);
    const coList = await listGet({
      request: new Request(`${ORIGIN}/api/tournaments`, { headers: { Cookie: coCookie } }),
      env,
    });
    const coListBody = (await coList.json()) as { tournaments: Array<{ id: string }> };
    expect(coListBody.tournaments.map((row) => row.id)).toEqual([clubB.id]);

    const coDelete = await deleteTournament({
      request: new Request(`${ORIGIN}/api/tournaments/${clubA.id}`, { method: 'DELETE', headers: { Origin: ORIGIN, Cookie: coCookie } }),
      env,
      params: { id: clubA.id },
    });
    expect(coDelete.status).toBe(403);
    expect(sqlite.prepare('SELECT id FROM tournaments WHERE id = ?').get(clubA.id)).toBeTruthy();

    const ownerDelete = await deleteTournament({
      request: new Request(`${ORIGIN}/api/tournaments/club-a-2`, { method: 'DELETE', headers: { Origin: ORIGIN, Cookie: owner1 } }),
      env,
      params: { id: 'club-a-2' },
    });
    expect(ownerDelete.status).toBe(200);
  });
});
