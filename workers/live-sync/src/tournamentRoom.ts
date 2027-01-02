import { jsonResponse, notFound, badRequest, websocketUpgradeResponse } from './http.ts';
import { buildUpdateMessage, isClientMutationMessage, MAX_CLIENT_MESSAGE_BYTES, parsePublishPayload, SPECTATOR_TAG } from './protocol.ts';
import { isValidSlug } from './slug.ts';
import { isPublicLiveStatus, type DurableObjectState, type HibernatableWebSocket, type LiveSyncEnv, type WebSocketRequestResponsePairLike } from './types.ts';

interface RoomRow {
  slug: string;
  status: string;
  version: number;
  updated_at: string;
  snapshot: string;
}

interface SocketAttachment {
  slug: string;
  role: 'spectator';
}

function createPair(): { client: HibernatableWebSocket; server: HibernatableWebSocket } {
  const Pair = (globalThis as { WebSocketPair?: new () => { 0: HibernatableWebSocket; 1: HibernatableWebSocket } }).WebSocketPair;
  if (!Pair) {
    throw new Error('WebSocketPair unavailable');
  }
  const pair = new Pair();
  return { client: pair[0], server: pair[1] };
}

function autoResponsePair(): WebSocketRequestResponsePairLike | undefined {
  const Ctor = (globalThis as { WebSocketRequestResponsePair?: new (request: string, response: string) => WebSocketRequestResponsePairLike }).WebSocketRequestResponsePair;
  return Ctor ? new Ctor('ping', 'pong') : undefined;
}

/** Removes private player gender from cached public snapshots, including ones stored by older versions. */
function withoutPlayerGender(snapshot: unknown): unknown {
  if (typeof snapshot !== 'object' || snapshot === null || !('players' in snapshot)) return snapshot;
  const players = (snapshot as { players: unknown }).players;
  if (!Array.isArray(players)) return snapshot;
  return {
    ...snapshot,
    players: players.map((player: unknown) => {
      if (typeof player !== 'object' || player === null || !('gender' in player)) return player;
      const { gender: _gender, ...rest } = player as Record<string, unknown>;
      void _gender;
      return rest;
    }),
  };
}

export class TournamentRoom {
  private readonly ctx: DurableObjectState;

  constructor(ctx: DurableObjectState, _env: LiveSyncEnv) {
    this.ctx = ctx;
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        slug TEXT NOT NULL,
        status TEXT NOT NULL,
        version INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        snapshot TEXT NOT NULL
      )
    `);
    const pair = autoResponsePair();
    if (pair) {
      this.ctx.setWebSocketAutoResponse(pair);
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
        return this.openSpectatorSocket(request, url);
      }
      if (request.method === 'POST' && url.pathname.endsWith('/publish')) {
        return this.publish(request);
      }
      if (request.method === 'POST' && url.pathname.endsWith('/disconnect')) {
        this.ctx.storage.sql.exec('DELETE FROM room_state WHERE id = ?', 1);
        this.disconnectAll('deleted');
        return jsonResponse({ ok: true, disconnected: true });
      }
      return notFound();
    } catch {
      return jsonResponse({ error: 'unavailable' }, 503);
    }
  }

  async webSocketMessage(ws: HibernatableWebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string' && message.byteLength > MAX_CLIENT_MESSAGE_BYTES) {
      ws.close(1009, 'too_large');
      return;
    }
    const text = typeof message === 'string' ? message : new TextDecoder().decode(message);
    if (new TextEncoder().encode(text).byteLength > MAX_CLIENT_MESSAGE_BYTES) {
      ws.close(1009, 'too_large');
      return;
    }
    if (text === 'ping') {
      ws.send('pong');
      return;
    }
    if (isClientMutationMessage(text)) {
      ws.send(JSON.stringify({ type: 'error', error: 'read_only' }));
    }
  }

  async webSocketClose(ws: HibernatableWebSocket, code: number, reason: string): Promise<void> {
    if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) {
      ws.close(code, reason);
    }
  }

  async webSocketError(ws: HibernatableWebSocket): Promise<void> {
    try {
      ws.close(1011, 'error');
    } catch {
      // The socket may already be gone.
    }
  }

  private readState(): RoomRow | null {
    const rows = this.ctx.storage.sql.exec('SELECT slug, status, version, updated_at, snapshot FROM room_state WHERE id = ?', 1).toArray<RoomRow>();
    return rows[0] ?? null;
  }

  private writeState(row: RoomRow): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO room_state (id, slug, status, version, updated_at, snapshot)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         slug = excluded.slug,
         status = excluded.status,
         version = excluded.version,
         updated_at = excluded.updated_at,
         snapshot = excluded.snapshot`,
      1,
      row.slug,
      row.status,
      row.version,
      row.updated_at,
      row.snapshot,
    );
  }

  private openSpectatorSocket(request: Request, url: URL): Response {
    const slug = (url.searchParams.get('slug') ?? '').trim().toLowerCase();
    const status = (url.searchParams.get('status') ?? '').trim();
    if (!isValidSlug(slug) || !isPublicLiveStatus(status)) {
      return notFound();
    }
    const stored = this.readState();
    if (stored && stored.slug === slug && stored.status === 'draft') {
      return notFound();
    }
    const { client, server } = createPair();
    this.ctx.acceptWebSocket(server, [SPECTATOR_TAG]);
    const attachment: SocketAttachment = { slug, role: 'spectator' };
    server.serializeAttachment(attachment);
    if (stored?.snapshot) {
      try {
        const snapshot = withoutPlayerGender(JSON.parse(stored.snapshot) as unknown);
        server.send(
          JSON.stringify({
            type: 'update',
            slug,
            version: stored.version,
            updatedAt: stored.updated_at,
            snapshot,
          }),
        );
      } catch {
        // Ignore a corrupt cached snapshot; the next publish repairs it.
      }
    }
    void request;
    return websocketUpgradeResponse(client);
  }

  private async publish(request: Request): Promise<Response> {
    const raw = await request.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      return badRequest();
    }
    const url = new URL(request.url);
    const slug = (url.searchParams.get('slug') ?? '').trim().toLowerCase();
    if (!isValidSlug(slug)) {
      return badRequest();
    }
    const payload = parsePublishPayload(parsed, slug);
    if (!payload) {
      return badRequest();
    }
    this.writeState({
      slug,
      status: payload.status,
      version: payload.version,
      updated_at: payload.updatedAt,
      snapshot: JSON.stringify(payload.snapshot),
    });
    if (payload.status === 'draft') {
      this.disconnectAll('unpublished');
      return jsonResponse({ ok: true, disconnected: true });
    }
    const message = JSON.stringify(buildUpdateMessage(slug, payload));
    for (const socket of this.ctx.getWebSockets(SPECTATOR_TAG)) {
      try {
        socket.send(message);
      } catch {
        // Dropped sockets are cleaned up by the close handler.
      }
    }
    return jsonResponse({ ok: true, sockets: this.ctx.getWebSockets(SPECTATOR_TAG).length });
  }

  private disconnectAll(reason: string): void {
    for (const socket of this.ctx.getWebSockets(SPECTATOR_TAG)) {
      try {
        socket.close(4001, reason);
      } catch {
        // Ignore already-closed sockets.
      }
    }
  }
}
