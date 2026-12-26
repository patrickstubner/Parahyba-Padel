import { describe, expect, it } from '@rstest/core';
import { validateMigrationSequence } from '../../functions/lib/migrations.ts';
import { validateLivestreamUrl } from '../../functions/lib/validation.ts';
import { applyMigrations, createMemoryD1, listMigrationFiles } from './helpers/sqlite-d1.ts';
import { DatabaseSync } from 'node:sqlite';

describe('D1 schema migrations', () => {
  it('keeps numbered expand-and-contract filenames and SQL rules', () => {
    const files = listMigrationFiles();
    expect(files.map((file) => file.name)).toContain('0001_init.sql');
    expect(files.map((file) => file.name)).toContain('0002_organizer_auth.sql');
    expect(files.map((file) => file.name)).toContain('0003_super_admin.sql');
    expect(files.map((file) => file.name)).toContain('0004_user_accounts.sql');
    expect(validateMigrationSequence(files)).toEqual([]);
    expect(
      validateMigrationSequence([
        { name: '0001_init.sql', sql: 'CREATE TABLE tournaments (id TEXT);' },
        { name: '0002_drop.sql', sql: 'DROP TABLE tournaments;' },
      ])
    ).toEqual([expect.stringContaining('expand migrations must not contract schema')]);
  });

  it('creates the required tables, indexes, and constraints', () => {
    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec('PRAGMA foreign_keys = ON');
    applyMigrations(sqlite);

    const tables = sqlite
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`)
      .all()
      .map((row) => (row as { name: string }).name);
    expect(tables).toEqual(
      expect.arrayContaining([
        'courts',
        'groups',
        'matches',
        'players',
        'rounds',
        'tournament_organizers',
        'tournaments',
      ])
    );

    const indexes = sqlite
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'index'`)
      .all()
      .map((row) => (row as { name: string }).name);
    expect(indexes).toContain('idx_tournaments_is_test');
    expect(indexes).toContain('idx_tournament_organizers_tournament');
    expect(indexes).toContain('idx_tournament_organizers_qr_token_hash');
    expect(indexes).toContain('idx_tournament_organizers_single_owner');
    expect(indexes).toContain('idx_tournaments_created_by_organizer_id');
    expect(tables).toContain('auth_rate_limits');
    expect(tables).toContain('super_admin_sessions');
    expect(tables).toContain('user_accounts');
    expect(indexes).toContain('idx_user_accounts_email');

    sqlite
      .prepare(
        `INSERT INTO tournaments (
          id, slug, title, event_date, format, created_at, is_test
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run('t1', 'club-open', 'Club Open', '2026-12-25', 'americano', '2026-12-25T00:00:00Z', 0);

    expect(() =>
      sqlite
        .prepare(
          `INSERT INTO tournaments (
            id, slug, title, event_date, format, created_at, is_test
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run('t2', 'club-open', 'Dup', '2026-12-25', 'americano', '2026-12-25T00:00:00Z', 0)
    ).toThrow();

    expect(() =>
      sqlite
        .prepare(
          `INSERT INTO tournaments (
            id, slug, title, event_date, format, target_value, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run('t3', 'bad-target', 'Bad', '2026-12-25', 'americano', 100, '2026-12-25T00:00:00Z')
    ).toThrow();

    sqlite
      .prepare(`INSERT INTO courts (id, tournament_id, position, name, livestream_url) VALUES (?, ?, ?, ?, ?)`)
      .run('c1', 't1', 1, 'Quadra 1', 'https://youtube.com/live/club');

    expect(() =>
      sqlite
        .prepare(`INSERT INTO courts (id, tournament_id, position, name, livestream_url) VALUES (?, ?, ?, ?, ?)`)
        .run('c2', 't1', 2, 'Quadra 2', 'http://youtube.com/live/club')
    ).toThrow();

    sqlite
      .prepare(
        `INSERT INTO players (id, tournament_id, group_id, name, joined_from_round) VALUES (?, ?, ?, ?, ?)`
      )
      .run('p1', 't1', null, 'Ana', 1);

    const player = sqlite.prepare(`SELECT group_id, joined_from_round FROM players WHERE id = ?`).get('p1') as {
      group_id: string | null;
      joined_from_round: number;
    };
    expect(player.group_id).toBeNull();
    expect(player.joined_from_round).toBe(1);
  });

  it('rejects unsafe livestream URLs before they reach SQL', () => {
    const { sqlite } = createMemoryD1();
    sqlite
      .prepare(
        `INSERT INTO tournaments (
          id, slug, title, event_date, format, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run('t1', 'club-open', 'Club Open', '2026-12-25', 'americano', '2026-12-25T00:00:00Z');

    for (const candidate of [`java${'script:'}alert(1)`, 'data:text/html,x', 'http://example.com']) {
      expect(validateLivestreamUrl(candidate).ok).toBe(false);
    }
  });
});
