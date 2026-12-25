import { jsonResponse, tooManyRequests } from './headers.ts';
import { isSameOriginRequest } from './origin.ts';
import { consumeRateLimit } from './rateLimit.ts';
import { clientIp } from './origin.ts';
import type { Env } from '../types.ts';

export function unavailable(): Response {
  return jsonResponse({ error: 'unavailable' }, 503);
}

export function unauthorized(): Response {
  return jsonResponse({ error: 'unauthorized' }, 401);
}

export function forbidden(): Response {
  return jsonResponse({ error: 'forbidden' }, 403);
}

export function badRequest(): Response {
  return jsonResponse({ error: 'invalid_request' }, 400);
}

export function notFound(): Response {
  return jsonResponse({ error: 'not_found' }, 404);
}

export function requireSameOrigin(request: Request): Response | null {
  return isSameOriginRequest(request) ? null : forbidden();
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function enforceRateLimit(
  env: Env,
  request: Request,
  action: string,
  limit: number,
  windowSeconds: number,
  nowSeconds: number,
): Promise<Response | null> {
  if (!env.DB) {
    return unavailable();
  }
  const result = await consumeRateLimit(env.DB, `${action}:${clientIp(request)}`, limit, windowSeconds, nowSeconds);
  if (!result.ok) {
    return tooManyRequests(result.retryAfterSeconds);
  }
  return null;
}

export function nowIso(now = new Date()): string {
  return now.toISOString();
}

export function nowSeconds(now = new Date()): number {
  return Math.floor(now.getTime() / 1000);
}

export function methodNotAllowed(): Response {
  return jsonResponse({ error: 'method_not_allowed' }, 405);
}

