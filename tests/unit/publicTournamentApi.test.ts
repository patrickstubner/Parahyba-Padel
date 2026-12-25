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

  it('returns 404 for draft tournaments and 200 for public live or completed rows', async () => {
    const { d1, sqlite } = createMemoryD1();
    const insert = sqlite.prepare(
      `INSERT INTO tournaments (
        id, slug, title, event_date, format, score_unit, score_mode, target_value, status, version, is_test, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    insert.run('live-1', 'club-live', 'Club Live', '2026-12-25', 'americano', 'games', 'total', 6, 'live', 2, 0, '2026-12-25T00:00:00Z');
    insert.run(
      'done-1',
      'club-completed',
      'Club Completed',
      '2026-12-24',
      'mexicano',
      'games',
      'total',
      6,
      'completed',
      3,
      0,
      '2026-12-24T00:00:00Z',
    );
    insert.run('draft-1', 'club-draft', 'Club Draft', '2026-12-26', 'americano', 'games', 'total', 6, 'draft', 1, 0, '2026-12-26T00:00:00Z');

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
    expect(draft.status).toBe(404);
    expect(await draft.json()).toEqual({ error: 'not_found' });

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
