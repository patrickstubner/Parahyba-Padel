/** Minimal Cloudflare types so the live-sync Worker typechecks without extra packages. */

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(columnName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
  run(): Promise<{ success: boolean }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface DurableObjectId {
  toString(): string;
}

export interface DurableObjectStub {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface DurableObjectNamespace {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId): DurableObjectStub;
}

export interface SqlStorageCursor {
  toArray<T = Record<string, unknown>>(): T[];
  one<T = Record<string, unknown>>(): T | null;
}

export interface SqlStorage {
  exec(query: string, ...bindings: unknown[]): SqlStorageCursor;
}

export interface DurableObjectStorage {
  sql: SqlStorage;
}

export interface HibernatableWebSocket extends WebSocket {
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}

export interface WebSocketRequestResponsePairLike {
  getRequest(): string;
  getResponse(): string;
}

export interface DurableObjectState {
  acceptWebSocket(ws: HibernatableWebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): HibernatableWebSocket[];
  setWebSocketAutoResponse(pair?: WebSocketRequestResponsePairLike): void;
  storage: DurableObjectStorage;
  blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
}

export interface LiveSyncEnv {
  TOURNAMENT_ROOM: DurableObjectNamespace;
  DB?: D1Database;
  LIVE_SYNC_INTERNAL_SECRET?: string;
  APP_ENV?: string;
}

export const PUBLIC_LIVE_STATUSES = ['live', 'completed', 'archived'] as const;
export type PublicLiveStatus = (typeof PUBLIC_LIVE_STATUSES)[number];

export function isPublicLiveStatus(value: unknown): value is PublicLiveStatus {
  return value === 'live' || value === 'completed' || value === 'archived';
}
