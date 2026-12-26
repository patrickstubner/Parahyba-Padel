/** Minimal D1 types so Pages Functions typecheck without extra packages. */

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(columnName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch?(statements: D1PreparedStatement[]): Promise<unknown>;
}

export interface LiveSyncBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface Env {
  DB?: D1Database;
  APP_ENV?: string;
  SESSION_SIGNING_KEY?: string;
  TOKEN_HASH_KEY?: string;
  SESSION_TTL_SECONDS?: string;
  SUPER_ADMIN_SECRET?: string;
  /** Normalized email of the env-configured primary admin login. */
  ADMIN_EMAIL?: string;
  /** Password of the env-configured primary admin login (falls back to SUPER_ADMIN_SECRET). */
  ADMIN_PASSWORD?: string;
  LIVE_SYNC?: LiveSyncBinding;
  LIVE_SYNC_INTERNAL_SECRET?: string;
}

export interface PagesContext {
  request: Request;
  env: Env;
  params?: Record<string, string>;
  /** Present on Cloudflare Pages; lets handlers finish best-effort work after the response is sent. */
  waitUntil?: (promise: Promise<unknown>) => void;
}
