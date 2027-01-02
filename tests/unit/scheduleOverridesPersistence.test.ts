import { describe, expect, it } from '@rstest/core';
import { onRequestPut } from '../../functions/api/t/[slug]/snapshot.ts';
import { ADMIN_SESSION_COOKIE, createAdminSessionValue } from '../../functions/lib/adminSession.ts';
import type { D1Database, Env } from '../../functions/types.ts';

function makeContext(db: D1Database, request: Request, slug = 'override-fallback-test') {
  return {
    request,
    env: {
      DB: db,
      SESSION_SIGNING_KEY: 'test-signing-key-0000000000000000',
      ADMIN_EMAIL: 'org@club.test',
    } as unknown as Env,
    params: { slug },
    waitUntil: () => {},
    passThroughOnException: () => {},
    next: async () => new Response('not found', { status: 404 }),
    data: {},
  };
}

function makeOverrideDb(mode: 'migrated' | 'missing_column' | 'constraint_error') {
  const tournaments = new Map<string, Record<string, unknown>>();
  const persistedOverrides: Array<string | null> = [];

  const execSql = (sql: string, params: unknown[]) => {
    const trimmed = sql.trim();
    if (/schedule_overrides/i.test(trimmed)) {
      if (mode === 'missing_column') {
        throw new Error('D1_ERROR: no such column: schedule_overrides');
      }
      if (mode === 'constraint_error') {
        throw new Error('D1_ERROR: SQLITE_CONSTRAINT: CHECK constraint failed: schedule_overrides');
      }
      persistedOverrides.push(params[0] as string | null);
      const row = tournaments.get(String(params[1]));
      if (row) {
        row.schedule_overrides = params[0];
      }
      return;
    }
    if (/^INSERT INTO tournaments/i.test(trimmed)) {
      tournaments.set(String(params[0]), {
        id: params[0],
        slug: params[1],
        created_by: params[2],
        title: params[3],
        event_date: params[4],
        format: params[5],
        status: params[12],
        version: params[13],
        revision: params[14],
        schedule_overrides: null,
      });
    } else if (/^UPDATE tournaments SET/i.test(trimmed)) {
      const id = String(params[params.length - 1]);
      const row = tournaments.get(id);
      if (row) {
        row.version = Number(row.version ?? 1) + 1;
      }
    }
  };

  const querySql = (sql: string, params: unknown[]) => {
    const trimmed = sql.trim();
    if (/FROM tournaments\s+WHERE/i.test(trimmed)) {
      const row = [...tournaments.values()].find((t) => params.includes(t.slug) || params.includes(t.id)) ?? null;
      return row ? [row] : [];
    }
    if (/rate_limits/i.test(trimmed)) return [{ count: 1 }];
    if (/FROM user_accounts/i.test(trimmed)) {
      return [
        {
          id: 'u1',
          email: 'org@club.test',
          display_name: 'Organizer',
          role: 'admin',
          password_hash: 'x',
          session_version: 1,
          disabled_at: null,
        },
      ];
    }
    if (/FROM users WHERE email/i.test(trimmed)) return [];
    return [];
  };

  const makeStmt = (sql: string, params: unknown[] = []) => ({
    bind: (...next: unknown[]) => makeStmt(sql, next),
    first: async () => querySql(sql, params)[0] ?? null,
    all: async () => ({ results: querySql(sql, params) }),
    run: async () => {
      execSql(sql, params);
      return { success: true, meta: { changes: 1 } };
    },
  });

  const db = {
    prepare: (sql: string) => makeStmt(sql),
    batch: async (stmts: Array<{ run: () => Promise<unknown> }>) => {
      for (const s of stmts) await s.run();
      return [];
    },
  } as unknown as D1Database;

  return { db, tournaments, persistedOverrides };
}

function makeSnapshot(scheduleOverrides: unknown) {
  return {
    id: 't-override-1',
    title: 'Override Fallback Test',
    eventDate: '2027-01-10',
    format: 'americano',
    status: 'live',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    startTime: '18:00',
    endTime: '21:00',
    revision: 1,
    pairingMode: 'americano_individual',
    isTest: false,
    isPrivateTest: false,
    groups: [],
    courts: [{ number: 1, name: 'Quadra 1', livestreamUrl: null }],
    players: [
      { id: 'p1', name: 'P1', groupId: null, active: true, joinedFromRound: 1 },
      { id: 'p2', name: 'P2', groupId: null, active: true, joinedFromRound: 1 },
      { id: 'p3', name: 'P3', groupId: null, active: true, joinedFromRound: 1 },
      { id: 'p4', name: 'P4', groupId: null, active: true, joinedFromRound: 1 },
    ],
    matches: [],
    groupRounds: { open: 1 },
    scheduleOverrides,
  };
}

const SAMPLE_OVERRIDE = [
  {
    matchId: 'open-r2-c1',
    groupId: null,
    roundNumber: 3,
    courtNumber: 1,
    teamA: ['p1', 'p2'],
    teamB: ['p3', 'p4'],
  },
];

async function makeAdminCookie(): Promise<string> {
  const token = await createAdminSessionValue('test-signing-key-0000000000000000', {
    kind: 'admin',
    ver: 1,
    exp: Math.floor(Date.now() / 1000) + 3600,
    uid: 'u1',
    eml: 'org@club.test',
  });
  return `${ADMIN_SESSION_COOKIE}=${token}`;
}

describe('schedule_overrides D1 fallback behavior (MEDIUM D)', () => {
  it('falls back and returns ok:true ONLY when schedule_overrides column is missing AND overrides list is empty', async () => {
    const cookie = await makeAdminCookie();
    const { db } = makeOverrideDb('missing_column');

    const res = await onRequestPut(
      makeContext(
        db,
        new Request('https://example.test/api/t/override-fallback-test/snapshot', {
          method: 'PUT',
          headers: { 'content-type': 'application/json', origin: 'https://example.test', cookie },
          body: JSON.stringify(makeSnapshot([])),
        }),
      ),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok?: boolean };
    expect(body.ok).toBe(true);
  });

  it('returns 503 error instead of silently dropping non-empty scheduleOverrides when column is missing', async () => {
    const cookie = await makeAdminCookie();
    const { db } = makeOverrideDb('missing_column');

    const res = await onRequestPut(
      makeContext(
        db,
        new Request('https://example.test/api/t/override-fallback-test/snapshot', {
          method: 'PUT',
          headers: { 'content-type': 'application/json', origin: 'https://example.test', cookie },
          body: JSON.stringify(makeSnapshot(SAMPLE_OVERRIDE)),
        }),
      ),
    );
    expect(res.status).toBe(503);
  });

  it('returns 503 error on non-missing-column DB errors mentioning schedule_overrides even when list is empty', async () => {
    const cookie = await makeAdminCookie();
    const { db } = makeOverrideDb('constraint_error');

    const res = await onRequestPut(
      makeContext(
        db,
        new Request('https://example.test/api/t/override-fallback-test/snapshot', {
          method: 'PUT',
          headers: { 'content-type': 'application/json', origin: 'https://example.test', cookie },
          body: JSON.stringify(makeSnapshot([])),
        }),
      ),
    );
    expect(res.status).toBe(503);
  });

  it('persists non-empty scheduleOverrides and clears them with [] when migration 0015 is applied', async () => {
    const cookie = await makeAdminCookie();
    const { db, persistedOverrides } = makeOverrideDb('migrated');

    const saveRes = await onRequestPut(
      makeContext(
        db,
        new Request('https://example.test/api/t/override-fallback-test/snapshot', {
          method: 'PUT',
          headers: { 'content-type': 'application/json', origin: 'https://example.test', cookie },
          body: JSON.stringify(makeSnapshot(SAMPLE_OVERRIDE)),
        }),
      ),
    );
    expect(saveRes.status).toBe(200);
    expect(persistedOverrides[0]).toContain('open-r2-c1');

    const clearRes = await onRequestPut(
      makeContext(
        db,
        new Request('https://example.test/api/t/override-fallback-test/snapshot', {
          method: 'PUT',
          headers: { 'content-type': 'application/json', origin: 'https://example.test', cookie },
          body: JSON.stringify(makeSnapshot([])),
        }),
      ),
    );
    expect(clearRes.status).toBe(200);
    expect(persistedOverrides[1]).toBeNull();
  });
});
