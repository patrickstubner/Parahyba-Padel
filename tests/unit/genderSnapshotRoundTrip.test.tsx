import { afterEach, describe, expect, it } from '@rstest/core';
import { createElement } from 'react';
import { cleanup, render } from '@testing-library/react';
import { onRequestGet } from '../../functions/api/t/[slug].ts';
import { onRequestPut } from '../../functions/api/t/[slug]/snapshot.ts';
import { onRequestPost as ensurePost } from '../../functions/api/organizers/ensure.ts';
import { publishLiveSyncSnapshot } from '../../functions/lib/liveSyncPublish.ts';
import type { Env, LiveSyncBinding, PagesContext } from '../../functions/types.ts';
import { createTournament } from '../../src/engine/engine.ts';
import type { Group, Player } from '../../src/engine/types.ts';
import { COPY } from '../../src/i18n.ts';
import { applyGripoImport, parseDelimitedRoster } from '../../src/lib/gripoImport.ts';
import { parseLiveSyncMessage } from '../../src/lib/liveSync.ts';
import { parsePublicTournament, storedTournamentFromPublic } from '../../src/lib/publicTournament.ts';
import { buildTournamentSnapshot, publishTournamentSnapshot } from '../../src/lib/tournamentApi.ts';
import { startTournamentFromDraft } from '../../src/state/draftOps.ts';
import { parseSession, type AppSession, type StoredTournament } from '../../src/state/storage.ts';
import { emptyDraft } from '../../src/state/templates.ts';
import { LiveScreen } from '../../src/ui/LiveScreen.tsx';
import { TvScreen } from '../../src/ui/TvScreen.tsx';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';

const ORIGIN = 'https://example.test';
const SLUG = 'gender-round-trip';

async function harness() {
  const { d1, sqlite } = createMemoryD1();
  const live: Array<Record<string, unknown>> = [];
  const binding: LiveSyncBinding = {
    async fetch(input: RequestInfo | URL) {
      const request = input as Request;
      live.push((await request.json()) as Record<string, unknown>);
      return new Response('{}', { status: 200 });
    },
  };
  const env = {
    DB: d1,
    SESSION_SIGNING_KEY: 'test-session-signing-key-32bytes!!',
    SESSION_TTL_SECONDS: '86400',
    SUPER_ADMIN_SECRET: 'super-admin-test-secret-32bytes!!',
    ADMIN_EMAIL: 'admin@parahyba.test',
    ADMIN_PASSWORD: 'super-admin-test-secret-32bytes!!',
  } as unknown as Env;
  const ensured = await ensurePost({
    request: new Request(ORIGIN + '/api/organizers/ensure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: JSON.stringify({ slug: SLUG, title: 'Club', ownerName: 'Owner Club' }),
    }),
    env,
  } as PagesContext);
  expect(ensured.status).toBe(200);
  const cookie = (ensured.headers.get('Set-Cookie') ?? '')
    .split(/,(?=\s*[a-zA-Z0-9_-]+=)/)
    .map((segment) => segment.trim().split(';')[0] ?? '')
    .filter(Boolean)
    .join('; ');

  let lastError: unknown = null;
  const publish = async (tournament: StoredTournament) => {
    lastError = null;
    return publishTournamentSnapshot(SLUG, buildTournamentSnapshot(tournament), (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const headers = new Headers(init?.headers);
      headers.set('Origin', ORIGIN);
      headers.set('Cookie', cookie);
      const response = await onRequestPut({
        request: new Request(ORIGIN + String(input), { ...init, headers }),
        env,
        params: { slug: SLUG },
      } as unknown as PagesContext);
      if (!response.ok) lastError = await response.clone().json();
      return response;
    }) as typeof fetch);
  };
  const getPublic = async () => {
    const response = await onRequestGet({
      request: new Request(ORIGIN + '/api/t/' + SLUG),
      env,
      params: { slug: SLUG },
    } as unknown as PagesContext);
    expect(response.status).toBe(200);
    return (await response.json()) as {
      groups: Array<{ id: string; name: string; genderCategory?: string }>;
      players: Array<{ id: string; name: string }>;
    };
  };
  const getLive = async () => {
    await publishLiveSyncSnapshot(
      { ...env, LIVE_SYNC: binding, LIVE_SYNC_INTERNAL_SECRET: 'live-sync-internal-secret-32-bytes!!' } as Env,
      SLUG,
    );
    const message = live[live.length - 1];
    expect(message).toBeDefined();
    const parsed = parseLiveSyncMessage(JSON.stringify({ type: 'update', slug: SLUG, ...message }), SLUG);
    expect(parsed?.snapshot).toBeTruthy();
    return { raw: message, parsed };
  };
  const rows = () =>
    sqlite
      .prepare('SELECT name, gender_category FROM groups ORDER BY rowid')
      .all()
      .map((row) => ({ name: String(row.name), category: row.gender_category }));
  return { sqlite, publish, getPublic, getLive, rows, error: () => lastError };
}

const groups: Group[] = [
  { id: 'gm', name: 'Alpha', color: 'emerald', genderCategory: 'men' },
  { id: 'gw', name: 'Beta', color: 'sky', genderCategory: 'women' },
  { id: 'gx', name: 'Gamma', color: 'amber', genderCategory: 'mixed' },
  { id: 'ga', name: 'Delta', color: 'violet' },
];

function roster(): Player[] {
  const list: Player[] = [];
  for (const group of groups) {
    for (let i = 0; i < 4; i += 1) {
      const female = group.id === 'gw' || (group.id === 'gx' && i % 2 === 1);
      list.push({
        id: group.id + '-p' + i,
        name: group.name + ' Player ' + i,
        groupId: group.id,
        active: true,
        joinedFromRound: 1,
        gender: female ? 'female' : 'male',
      });
    }
  }
  return list;
}

function wrap(engine: StoredTournament['engine']): StoredTournament {
  return {
    id: 't-round-trip',
    slug: SLUG,
    title: 'Round Trip Cup',
    eventDate: '2027-01-02',
    completedAt: null,
    livestreams: {},
    engine: { ...engine, status: 'live' },
    phase: 'live',
    startTime: '18:00',
    endTime: '21:00',
    randomRounds: [],
    groupRandomRounds: {},
    queuedMatchIds: [],
    version: 1,
    isTest: false,
  };
}

function fixture(inputGroups: Group[] = groups, players: Player[] = roster()): StoredTournament {
  const created = createTournament({
    format: 'americano',
    americanoVariant: 'individual',
    courts: [1, 2, 3, 4].map((number) => ({ number })),
    groups: inputGroups,
    players,
  });
  if (!created.ok) throw new Error(created.error.message);
  return wrap(created.value);
}

function invalid(tournament: StoredTournament, groupId: string, gender: 'male' | 'female'): StoredTournament {
  const target = tournament.engine.players.find((player) => player.groupId === groupId)!;
  return {
    ...tournament,
    version: 2,
    engine: {
      ...tournament.engine,
      players: tournament.engine.players.map((player) => (player.id === target.id ? { ...player, gender } : player)),
    },
  };
}

afterEach(() => cleanup());

describe('gender category publishing round trip', () => {
  it('publishes every group category, stores it, and returns it to spectator and TV views without player gender', async () => {
    const h = await harness();
    const tournament = fixture();
    const snapshot = buildTournamentSnapshot(tournament);
    expect(snapshot.groups.map((group) => [group.id, group.genderCategory])).toEqual([
      ['gm', 'men'],
      ['gw', 'women'],
      ['gx', 'mixed'],
      ['ga', 'all'],
    ]);

    const published = await h.publish(tournament);
    expect(h.error()).toBeNull();
    expect(published.ok).toBe(true);
    expect(h.rows()).toEqual([
      { name: 'Alpha', category: 'men' },
      { name: 'Beta', category: 'women' },
      { name: 'Gamma', category: 'mixed' },
      { name: 'Delta', category: null },
    ]);
    expect(h.sqlite.prepare("SELECT gender FROM players WHERE name = 'Beta Player 0'").get()?.gender).toBe('female');

    const body = await h.getPublic();
    expect(body.groups.map((group) => group.genderCategory)).toEqual(['men', 'women', 'mixed', undefined]);
    expect(body.groups.map((group) => group.name)).toEqual(['Alpha', 'Beta', 'Gamma', 'Delta']);
    expect(JSON.stringify(body)).not.toMatch(/"gender"|"male"|"female"/);

    const live = await h.getLive();
    expect(JSON.stringify(live.raw)).not.toMatch(/"gender"|"male"|"female"/);
    expect(live.parsed?.snapshot?.groups.map((group) => group.genderCategory)).toEqual([
      'men',
      'women',
      'mixed',
      undefined,
    ]);

    const parsed = parsePublicTournament(body);
    expect(parsed).not.toBeNull();
    if (!parsed) return;
    const restored = storedTournamentFromPublic(parsed);
    expect(restored.engine.groups.map((group) => [group.id, group.color])).toEqual(
      groups.map((group) => [group.id, group.color]),
    );
    expect(buildTournamentSnapshot(restored).groups.map((group) => group.genderCategory)).toEqual([
      'men',
      'women',
      'mixed',
      'all',
    ]);

    const spectator = render(
      createElement(LiveScreen, {
        copy: COPY.en,
        locale: 'en',
        tournament: restored,
        pendingScores: {},
        readOnly: true,
        spectator: true,
        onPending: () => {},
        onTournament: () => {},
        onSetup: () => {},
        onToast: () => {},
      }),
    );
    const tv = render(createElement(TvScreen, { copy: COPY.en, tournament: restored }));
    for (const text of [spectator.container.textContent ?? '', tv.container.textContent ?? '']) {
      expect(text).toContain('Alpha (' + COPY.en.groupGenderMen + ')');
      expect(text).toContain('Beta (' + COPY.en.groupGenderWomen + ')');
      expect(text).toContain('Gamma (' + COPY.en.groupGenderMixed + ')');
      expect(text).not.toContain('Delta (');
    }
  });

  it('rejects publishing an opposite-gender player into a men or women group and keeps the stored tournament', async () => {
    const h = await harness();
    const tournament = fixture();
    expect((await h.publish(tournament)).ok).toBe(true);

    for (const [groupId, gender] of [
      ['gm', 'female'],
      ['gw', 'male'],
    ] as const) {
      const rejected = await h.publish(invalid(tournament, groupId, gender));
      expect(rejected.ok).toBe(false);
      expect(rejected.status).toBe(400);
      expect(h.error()).toEqual({ error: 'group_gender_mismatch' });
    }
    expect(h.sqlite.prepare("SELECT gender FROM players WHERE name = 'Alpha Player 0'").get()?.gender).toBe('male');
    expect(h.rows()[0]).toEqual({ name: 'Alpha', category: 'men' });

    const fresh = await harness();
    expect((await fresh.publish(invalid(fixture(), 'gm', 'female'))).status).toBe(400);
    expect(fresh.error()).toEqual({ error: 'group_gender_mismatch' });
    expect(fresh.rows()).toEqual([]);

    const opened: StoredTournament = {
      ...tournament,
      version: 2,
      engine: {
        ...tournament.engine,
        groups: tournament.engine.groups.map((group) =>
          group.id === 'gm' ? { ...group, genderCategory: 'all' as const } : group,
        ),
        players: tournament.engine.players.map((player) =>
          player.id === 'gm-p0' ? { ...player, gender: 'female' as const } : player,
        ),
      },
    };
    expect((await h.publish(opened)).ok).toBe(true);
    expect(h.rows()[0]).toEqual({ name: 'Alpha', category: null });
    expect((await h.getPublic()).groups[0]?.genderCategory).toBeUndefined();
  });

  it('keeps imported categories and player genders through local storage and publishing', async () => {
    const h = await harness();
    const csv = [
      'Group,Player,Gender',
      'Herren (M),Anton,M',
      'Herren (M),Boris,M',
      'Herren (M),Cesar,M',
      'Herren (M),David,M',
      'Duo (Mix),Emil,M',
      'Duo (Mix),Frida,F',
      'Duo (Mix),Gustav,M',
      'Duo (Mix),Hanna,F',
    ].join('\n');
    const parsed = parseDelimitedRoster(csv);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const draft = emptyDraft('2027-01-02');
    const applied = applyGripoImport(
      draft,
      {
        groups: parsed.roster.groups.map((group) => ({ name: group.name, players: group.players })),
        ungrouped: parsed.roster.ungrouped,
        playerGenders: parsed.roster.playerGenders,
      },
      'replace',
    );
    const started = startTournamentFromDraft(applied.draft);
    if (!started.ok) throw new Error(started.error.message);
    const session: AppSession = {
      version: 1,
      locale: 'en',
      view: 'live',
      draft: applied.draft,
      tournament: wrap(started.value),
      pendingScores: {},
    };
    const restored = parseSession(JSON.parse(JSON.stringify(session)), session);
    expect(restored.tournament).not.toBeNull();
    if (!restored.tournament) return;

    const published = await h.publish(restored.tournament);
    expect(h.error()).toBeNull();
    expect(published.ok).toBe(true);
    expect(h.rows()).toEqual([
      { name: 'Herren (M)', category: 'men' },
      { name: 'Duo (Mix)', category: 'mixed' },
    ]);
    expect(h.sqlite.prepare("SELECT gender FROM players WHERE name = 'Frida'").get()?.gender).toBe('female');

    const body = await h.getPublic();
    expect(body.groups.map((group) => group.genderCategory)).toEqual(['men', 'mixed']);
    expect(JSON.stringify(body)).not.toMatch(/"gender"|"male"|"female"/);

    const men = restored.tournament.engine.groups.find((group) => group.genderCategory === 'men')!;
    expect((await h.publish(invalid(restored.tournament, men.id, 'female'))).status).toBe(400);
    expect(h.error()).toEqual({ error: 'group_gender_mismatch' });
  });
});
