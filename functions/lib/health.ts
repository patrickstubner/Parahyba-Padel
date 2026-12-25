import { queryFirst } from './d1.ts';
import { jsonResponse } from './headers.ts';
import type { Env } from '../types.ts';

export interface HealthBody {
  status: 'ok' | 'degraded';
  database: 'ok' | 'unbound' | 'unavailable';
}

export async function buildHealthResponse(env: Env): Promise<Response> {
  if (!env.DB) {
    const body: HealthBody = { status: 'degraded', database: 'unbound' };
    return jsonResponse(body, 503);
  }

  try {
    const row = await queryFirst<{ ok: number }>(env.DB, 'SELECT 1 AS ok');
    if (!row || row.ok !== 1) {
      const body: HealthBody = { status: 'degraded', database: 'unavailable' };
      return jsonResponse(body, 503);
    }
    const body: HealthBody = { status: 'ok', database: 'ok' };
    return jsonResponse(body, 200);
  } catch {
    const body: HealthBody = { status: 'degraded', database: 'unavailable' };
    return jsonResponse(body, 503);
  }
}
