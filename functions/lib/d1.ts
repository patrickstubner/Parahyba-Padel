import type { D1Database, D1PreparedStatement } from '../types.ts';

const FORBIDDEN_SQL = /\$\{|'\s*\+|"\s*\+|`\s*\+/;

export function assertParameterizedSql(sql: string): void {
  if (FORBIDDEN_SQL.test(sql)) {
    throw new Error('SQL must use bound parameters');
  }
}

export function prepareBound(db: D1Database, sql: string, params: readonly unknown[] = []): D1PreparedStatement {
  assertParameterizedSql(sql);
  const statement = db.prepare(sql);
  return params.length > 0 ? statement.bind(...params) : statement;
}

export async function queryFirst<T>(
  db: D1Database,
  sql: string,
  params: readonly unknown[] = []
): Promise<T | null> {
  return prepareBound(db, sql, params).first<T>();
}

export async function queryAll<T>(
  db: D1Database,
  sql: string,
  params: readonly unknown[] = []
): Promise<T[]> {
  const result = await prepareBound(db, sql, params).all<T>();
  return result.results;
}

export async function execute(db: D1Database, sql: string, params: readonly unknown[] = []): Promise<void> {
  await prepareBound(db, sql, params).run();
}

export async function executeChanges(db: D1Database, sql: string, params: readonly unknown[] = []): Promise<number> {
  const result = await prepareBound(db, sql, params).run();
  return typeof result.meta?.changes === 'number' ? result.meta.changes : 0;
}

export async function executeBatch(db: D1Database, statements: ReadonlyArray<{ sql: string; params?: readonly unknown[] }>): Promise<void> {
  const prepared = statements.map((statement) => prepareBound(db, statement.sql, statement.params ?? []));
  if (typeof db.batch === 'function') {
    await db.batch(prepared);
    return;
  }
  for (const statement of prepared) {
    await statement.run();
  }
}

const TABLE_ALIASES = new Set(['tournaments', 't']);

/**
 * Club, spectator, TV, photo, and organizer queries must hide Super-Admin test rows.
 * The alias is allowlisted so callers never interpolate untrusted identifiers.
 */
export function clubVisibleTournamentClause(alias: 'tournaments' | 't' = 'tournaments'): {
  sql: string;
  params: readonly [0];
} {
  if (!TABLE_ALIASES.has(alias)) {
    throw new Error('Unsupported tournament alias');
  }
  return {
    sql: `${alias}.is_test = ?`,
    params: [0],
  };
}

export const SELECT_CLUB_TOURNAMENT_BY_SLUG = `
  SELECT id, slug, title, event_date, format, status, version, revision, is_test
  FROM tournaments
  WHERE is_test = ? AND slug = ?
`;
