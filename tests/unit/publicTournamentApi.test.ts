import { describe, expect, it } from '@rstest/core';
import { onRequestGet } from '../../functions/api/t/[slug].ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';
import type { DatabaseSync } from 'node:sqlite';

function seedClub(sqlite: DatabaseSync) {
  sqlite
    .prepare(
      `INSERT INTO tournaments (
        id, slug, title, event_date, format, score_unit, score_mode, target_value, status, version, is_test, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run('club-1', 'club-open', 'Club Open', '2026-12-25', 'americano', 'games', 'total', 6, 'live', 4, 0, '2026-12-25T00:00:00Z');
  sqlite
    .prepare(
      `INSERT INTO tournaments (
        id, slug, title, event_date, format, created_at, is_test, version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run('test-1', 'hidden-test', 'Hidden Test', '2026-12-25', 'americano', '2026-12-25T00:00:00Z', 1, 1);
  sqlite.prepare('INSERT INTO players (id, tournament_id, group_id, name, active, joined_from_round) VALUES (?, ?, ?, ?, ?, ?)').run('p1', 'club-1', null, 'João', 1, 1);
}

describe('GET /api/t/:slug', () => {
  it('returns a public club tournament with ETag and hides is_test rows', async () => {
    const { d1, sqlite } = createMemoryD1();
    seedClub(sqlite);

    const visible = await onRequestGet({
      request: new Request('https://example.test/api/t/club-open'),
      env: { DB: d1 },
      params: { slug: 'club-open' },
    });
    expect(visible.status).toBe(200);
    expect(visible.headers.get('ETag')).toBe('"4"');
    const body = (await visible.json()) as { slug: string; players: Array<{ name: string }>; is_test?: unknown };
    expect(body.slug).toBe('club-open');
    expect(body.players[0]?.name).toBe('João');
    expect(body.is_test).toBeUndefined();

    const hidden = await onRequestGet({
      request: new Request('https://example.test/api/t/hidden-test'),
      env: { DB: d1 },
      params: { slug: 'hidden-test' },
    });
    expect(hidden.status).toBe(404);
    expect(await hidden.json()).toEqual({ error: 'not_found' });
  });

  it('returns 304 when If-None-Match matches the tournament version', async () => {
    const { d1, sqlite } = createMemoryD1();
    seedClub(sqlite);
    const response = await onRequestGet({
      request: new Request('https://example.test/api/t/club-open', { headers: { 'If-None-Match': '"4"' } }),
      env: { DB: d1 },
      params: { slug: 'club-open' },
    });
    expect(response.status).toBe(304);
    expect(response.headers.get('ETag')).toBe('"4"');
    expect(await response.text()).toBe('');
  });

  it('returns 200 pre-start preview for public drafts (without matches or rounds) and 200 for live or completed rows', async () => {
    const { d1, sqlite } = createMemoryD1();
    const insert = sqlite.prepare(
      `INSERT INTO tournaments (
        id, slug, title, event_date, start_time, end_time, format, score_unit, score_mode, target_value, status, version, is_test, is_private_test, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    insert.run('live-1', 'club-live', 'Club Live', '2026-12-25', '09:00', '13:00', 'americano', 'games', 'total', 6, 'live', 2, 0, 0, '2026-12-25T00:00:00Z');
    insert.run(
      'done-1',
      'club-completed',
      'Club Completed',
      '2026-12-24',
      null,
      null,
      'mexicano',
      'games',
      'total',
      6,
      'completed',
      3,
      0,
      0,
      '2026-12-24T00:00:00Z',
    );
    insert.run('draft-1', 'club-draft', 'Club Draft', '2026-12-26', '18:00', '21:00', 'mexicano', 'points', 'target', 21, 'draft', 1, 0, 0, '2026-12-26T00:00:00Z');
    insert.run('test-draft', 'test-draft', 'Hidden Test Draft', '2026-12-26', null, null, 'americano', 'games', 'total', 6, 'draft', 1, 1, 0, '2026-12-26T00:00:00Z');
    insert.run('priv-draft', 'private-draft', 'Private Test Draft', '2026-12-26', null, null, 'americano', 'games', 'total', 6, 'draft', 1, 1, 1, '2026-12-26T00:00:00Z');

    // Seed groups, courts, players, rounds, and matches on club-draft to prove matches/rounds/livestreamUrl are stripped.
    sqlite
      .prepare('INSERT INTO groups (id, tournament_id, name, court_count, color) VALUES (?, ?, ?, ?, ?)')
      .run('draft-1__g1', 'draft-1', 'Avançado', 2, 'emerald');
    sqlite
      .prepare('INSERT INTO courts (tournament_id, position, name, livestream_url) VALUES (?, ?, ?, ?)')
      .run('draft-1', 1, 'Quadra 1', 'https://youtube.com/watch?v=draft');
    const insertPlayer = sqlite.prepare(
      'INSERT INTO players (id, tournament_id, group_id, name, active, joined_from_round) VALUES (?, ?, ?, ?, ?, ?)',
    );
    insertPlayer.run('draft-1__p1', 'draft-1', 'draft-1__g1', 'Ana Silva', 1, 1);
    insertPlayer.run('draft-1__p2', 'draft-1', 'draft-1__g1', 'Bruno Costa', 1, 1);
    insertPlayer.run('draft-1__p3', 'draft-1', 'draft-1__g1', 'Carla Dias', 1, 1);
    insertPlayer.run('draft-1__p4', 'draft-1', 'draft-1__g1', 'Davi Lima', 1, 1);
    sqlite
      .prepare('INSERT INTO rounds (tournament_id, group_id, round_number, pairing_mode, created_at) VALUES (?, ?, ?, ?, ?)')
      .run('draft-1', 'draft-1__g1', 1, 'mexicano_balanced', '2026-12-26T00:00:00Z');
    sqlite
      .prepare(
        `INSERT INTO matches (
          id, tournament_id, group_id, round_number, court_number, team_a_p1, team_a_p2, team_b_p1, team_b_p2, score_a, score_b, status, voided
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run('draft-1__m1', 'draft-1', 'draft-1__g1', 1, 1, 'draft-1__p1', 'draft-1__p2', 'draft-1__p3', 'draft-1__p4', null, null, 'scheduled', 0);

    const live = await onRequestGet({
      request: new Request('https://example.test/api/t/club-live'),
      env: { DB: d1 },
      params: { slug: 'club-live' },
    });
    expect(live.status).toBe(200);
    expect(((await live.json()) as { slug: string; status: string }).slug).toBe('club-live');

    const completed = await onRequestGet({
      request: new Request('https://example.test/api/t/club-completed'),
      env: { DB: d1 },
      params: { slug: 'club-completed' },
    });
    expect(completed.status).toBe(200);
    expect(((await completed.json()) as { slug: string; status: string }).status).toBe('completed');

    const draft = await onRequestGet({
      request: new Request('https://example.test/api/t/club-draft'),
      env: { DB: d1 },
      params: { slug: 'club-draft' },
    });
    expect(draft.status).toBe(200);
    expect(draft.headers.get('ETag')).toBe('"1"');
    const draftBody = (await draft.json()) as {
      slug: string;
      title: string;
      status: string;
      startTime: string | null;
      endTime: string | null;
      format: string;
      mexicanoOption?: string;
      groups: Array<{ id: string; name: string; color?: string }>;
      courts: Array<{ number: number; name: string; livestreamUrl: string | null }>;
      players: Array<{ id: string; name: string; groupId: string | null }>;
      matches: unknown[];
      groupRounds: Record<string, number>;
    };
    expect(draftBody.slug).toBe('club-draft');
    expect(draftBody.title).toBe('Club Draft');
    expect(draftBody.status).toBe('draft');
    expect(draftBody.startTime).toBe('18:00');
    expect(draftBody.endTime).toBe('21:00');
    expect(draftBody.format).toBe('mexicano');
    expect(draftBody.mexicanoOption).toBe('balanced');
    expect(draftBody.groups).toEqual([{ id: 'g1', name: 'Avançado', color: 'emerald' }]);
    expect(draftBody.courts).toEqual([{ number: 1, name: 'Quadra 1', livestreamUrl: null }]);
    expect(draftBody.players.map((p) => p.name)).toEqual(['Ana Silva', 'Bruno Costa', 'Carla Dias', 'Davi Lima']);
    expect(draftBody.matches).toEqual([]);
    expect(draftBody.groupRounds).toEqual({});

    const draftNotModified = await onRequestGet({
      request: new Request('https://example.test/api/t/club-draft', { headers: { 'If-None-Match': '"1"' } }),
      env: { DB: d1 },
      params: { slug: 'club-draft' },
    });
    expect(draftNotModified.status).toBe(304);

    // Internal test drafts and unauthorized private test drafts MUST stay 404.
    const hiddenTestDraft = await onRequestGet({
      request: new Request('https://example.test/api/t/test-draft'),
      env: { DB: d1 },
      params: { slug: 'test-draft' },
    });
    expect(hiddenTestDraft.status).toBe(404);

    const hiddenPrivateDraft = await onRequestGet({
      request: new Request('https://example.test/api/t/private-draft'),
      env: { DB: d1 },
      params: { slug: 'private-draft' },
    });
    expect(hiddenPrivateDraft.status).toBe(404);

    const unknown = await onRequestGet({
      request: new Request('https://example.test/api/t/missing-slug'),
      env: { DB: d1 },
      params: { slug: 'missing-slug' },
    });
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({ error: 'not_found' });
  });

  it('rejects invalid slugs without leaking internals', async () => {
    const response = await onRequestGet({
      request: new Request('https://example.test/api/t/NOT VALID'),
      env: {},
      params: { slug: 'NOT VALID' },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_request' });
  });
});
