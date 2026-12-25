import { describe, expect, it } from '@rstest/core';
import {
  SELECT_CLUB_TOURNAMENT_BY_SLUG,
  assertParameterizedSql,
  clubVisibleTournamentClause,
  queryAll,
  queryFirst,
} from '../../functions/lib/d1.ts';
import { createMemoryD1 } from './helpers/sqlite-d1.ts';

describe('parameterized D1 helpers', () => {
  it('rejects interpolated SQL and binds values', async () => {
    expect(() => assertParameterizedSql('SELECT * FROM tournaments WHERE slug = ${slug}')).toThrow(
      /bound parameters/
    );

    const { d1, sqlite } = createMemoryD1();
    sqlite
      .prepare(
        `INSERT INTO tournaments (
          id, slug, title, event_date, format, created_at, is_test
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run('club-1', 'club-open', 'Club Open', '2026-12-25', 'americano', '2026-12-25T00:00:00Z', 0);
    sqlite
      .prepare(
        `INSERT INTO tournaments (
          id, slug, title, event_date, format, created_at, is_test
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run('test-1', 'hidden-test', 'Hidden Test', '2026-12-25', 'americano', '2026-12-25T00:00:00Z', 1);

    const visible = await queryFirst<{ slug: string }>(d1, SELECT_CLUB_TOURNAMENT_BY_SLUG, [0, 'club-open']);
    const hidden = await queryFirst<{ slug: string }>(d1, SELECT_CLUB_TOURNAMENT_BY_SLUG, [0, 'hidden-test']);
    expect(visible?.slug).toBe('club-open');
    expect(hidden).toBeNull();
  });

  it('builds an allowlisted is_test filter for club queries', async () => {
    const clause = clubVisibleTournamentClause('t');
    expect(clause.sql).toBe('t.is_test = ?');
    expect(clause.params).toEqual([0]);

    const { d1, sqlite } = createMemoryD1();
    sqlite
      .prepare(
        `INSERT INTO tournaments (
          id, slug, title, event_date, format, created_at, is_test
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run('club-1', 'club-open', 'Club Open', '2026-12-25', 'americano', '2026-12-25T00:00:00Z', 0);
    sqlite
      .prepare(
        `INSERT INTO tournaments (
          id, slug, title, event_date, format, created_at, is_test
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run('test-1', 'hidden-test', 'Hidden Test', '2026-12-25', 'mexicano', '2026-12-25T00:00:00Z', 1);

    const rows = await queryAll<{ slug: string }>(
      d1,
      `SELECT slug FROM tournaments t WHERE ${clause.sql} ORDER BY slug`,
      clause.params
    );
    expect(rows.map((row) => row.slug)).toEqual(['club-open']);
  });
});
