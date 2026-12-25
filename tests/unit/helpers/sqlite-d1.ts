import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { D1Database, D1PreparedStatement } from '../../../functions/types.ts';

function toSqlValues(params: readonly unknown[]): SQLInputValue[] {
  return params.map((value) => {
    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'bigint' ||
      value instanceof Uint8Array
    ) {
      return value;
    }
    throw new Error('Unsupported SQLite bind value');
  });
}

class SqliteStatement implements D1PreparedStatement {
  private params: unknown[] = [];

  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string
  ) {}

  bind(...values: unknown[]): D1PreparedStatement {
    this.params = values;
    return this;
  }

  async first<T = Record<string, unknown>>(columnName?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...toSqlValues(this.params)) as Record<string, unknown> | undefined;
    if (!row) {
      return null;
    }
    if (columnName) {
      return (row[columnName] as T) ?? null;
    }
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }> {
    const results = this.db.prepare(this.sql).all(...toSqlValues(this.params)) as T[];
    return { results, success: true };
  }

  async run(): Promise<{ success: boolean; meta: { changes: number } }> {
    const result = this.db.prepare(this.sql).run(...toSqlValues(this.params));
    return { success: true, meta: { changes: Number(result.changes ?? 0) } };
  }
}

export function createMemoryD1(migrate = true): { d1: D1Database; sqlite: DatabaseSync } {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  if (migrate) {
    applyMigrations(sqlite);
  }
  return {
    sqlite,
    d1: {
      prepare(query: string): D1PreparedStatement {
        return new SqliteStatement(sqlite, query);
      },
      async batch(statements: D1PreparedStatement[]) {
        sqlite.exec('BEGIN');
        try {
          const results = [];
          for (const statement of statements) {
            results.push(await statement.run());
          }
          sqlite.exec('COMMIT');
          return results;
        } catch (error) {
          sqlite.exec('ROLLBACK');
          throw error;
        }
      },
    },
  };
}

export function listMigrationFiles(directory = join(process.cwd(), 'migrations')): { name: string; sql: string }[] {
  return readdirSync(directory)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => ({
      name,
      sql: readFileSync(join(directory, name), 'utf8'),
    }));
}

export function applyMigrations(sqlite: DatabaseSync, directory = join(process.cwd(), 'migrations')): void {
  for (const file of listMigrationFiles(directory)) {
    sqlite.exec(file.sql);
  }
}
