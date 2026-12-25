import { DatabaseSync } from 'node:sqlite';
import { TournamentRoom } from '../../../workers/live-sync/src/tournamentRoom.ts';
import type {
  DurableObjectNamespace,
  DurableObjectState,
  HibernatableWebSocket,
  LiveSyncEnv,
  SqlStorageCursor,
} from '../../../workers/live-sync/src/types.ts';
import type { D1Database } from '../../../functions/types.ts';

export class FakeWebSocket {
  readyState = 1;
  sent: string[] = [];
  closed: { code: number; reason: string } | null = null;
  attachment: unknown = null;

  send(data: string): void {
    this.sent.push(String(data));
  }

  close(code = 1000, reason = ''): void {
    this.readyState = 3;
    this.closed = { code, reason };
  }

  serializeAttachment(value: unknown): void {
    this.attachment = value;
  }

  deserializeAttachment(): unknown {
    return this.attachment;
  }
}

class FakeSql {
  constructor(private readonly db: DatabaseSync) {}

  exec(query: string, ...bindings: unknown[]): SqlStorageCursor {
    const trimmed = query.trim();
    if (bindings.length === 0 && /^(CREATE|PRAGMA)\b/i.test(trimmed)) {
      this.db.exec(query);
      return cursor([]);
    }
    const statement = this.db.prepare(query);
    if (/^\s*SELECT\b/i.test(trimmed)) {
      const rows = statement.all(...(bindings as never[])) as Record<string, unknown>[];
      return cursor(rows);
    }
    statement.run(...(bindings as never[]));
    return cursor([]);
  }
}

function cursor(rows: Record<string, unknown>[]): SqlStorageCursor {
  return {
    toArray<T>() {
      return rows as T[];
    },
    one<T>() {
      return (rows[0] as T) ?? null;
    },
  };
}

export function createFakeDurableState(): DurableObjectState & { sockets: FakeWebSocket[]; autoResponse: { request: string; response: string } | null } {
  const sqlite = new DatabaseSync(':memory:');
  const sockets: FakeWebSocket[] = [];
  const state = {
    sockets,
    autoResponse: null as { request: string; response: string } | null,
    storage: { sql: new FakeSql(sqlite) },
    acceptWebSocket(ws: HibernatableWebSocket) {
      sockets.push(ws as unknown as FakeWebSocket);
    },
    getWebSockets() {
      return sockets.filter((socket) => socket.readyState === 1) as unknown as HibernatableWebSocket[];
    },
    setWebSocketAutoResponse(pair?: { getRequest?: () => string; getResponse?: () => string }) {
      if (!pair) {
        state.autoResponse = null;
        return;
      }
      state.autoResponse = {
        request: pair.getRequest?.() ?? 'ping',
        response: pair.getResponse?.() ?? 'pong',
      };
    },
    blockConcurrencyWhile<T>(callback: () => Promise<T>) {
      return callback();
    },
  };
  return state;
}

export function installWebSocketPair(): () => void {
  const originalPair = (globalThis as { WebSocketPair?: unknown }).WebSocketPair;
  const originalAuto = (globalThis as { WebSocketRequestResponsePair?: unknown }).WebSocketRequestResponsePair;
  class Pair {
    0: FakeWebSocket;
    1: FakeWebSocket;
    constructor() {
      this[0] = new FakeWebSocket();
      this[1] = new FakeWebSocket();
    }
  }
  class AutoPair {
    constructor(
      private readonly request: string,
      private readonly response: string,
    ) {}
    getRequest() {
      return this.request;
    }
    getResponse() {
      return this.response;
    }
  }
  (globalThis as unknown as { WebSocketPair: unknown }).WebSocketPair = Pair;
  (globalThis as unknown as { WebSocketRequestResponsePair: unknown }).WebSocketRequestResponsePair = AutoPair;
  return () => {
    (globalThis as unknown as { WebSocketPair?: unknown }).WebSocketPair = originalPair;
    (globalThis as unknown as { WebSocketRequestResponsePair?: unknown }).WebSocketRequestResponsePair = originalAuto;
  };
}

export function createRoomHarness(env: LiveSyncEnv): {
  room: TournamentRoom;
  state: ReturnType<typeof createFakeDurableState>;
} {
  const state = createFakeDurableState();
  const room = new TournamentRoom(state, env);
  return { room, state };
}

export function createNamespace(env: LiveSyncEnv): { namespace: DurableObjectNamespace; rooms: Map<string, ReturnType<typeof createRoomHarness>> } {
  const rooms = new Map<string, ReturnType<typeof createRoomHarness>>();
  const namespace: DurableObjectNamespace = {
    idFromName(name: string) {
      return { toString: () => name };
    },
    get(id) {
      const name = id.toString();
      let harness = rooms.get(name);
      if (!harness) {
        harness = createRoomHarness(env);
        rooms.set(name, harness);
      }
      return {
        fetch(input: RequestInfo | URL, init?: RequestInit) {
          const request = input instanceof Request ? input : new Request(String(input), init);
          return harness!.room.fetch(request);
        },
      };
    },
  };
  return { namespace, rooms };
}

export function liveSyncEnv(db: D1Database | undefined, secret: string | undefined, namespace: DurableObjectNamespace): LiveSyncEnv {
  return {
    TOURNAMENT_ROOM: namespace,
    DB: db as LiveSyncEnv['DB'],
    LIVE_SYNC_INTERNAL_SECRET: secret,
  };
}
