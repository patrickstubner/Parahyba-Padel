import { buildHealthResponse } from '../lib/health.ts';
import type { PagesContext } from '../types.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return buildHealthResponse(context.env);
}

export async function onRequestHead(context: PagesContext): Promise<Response> {
  const response = await buildHealthResponse(context.env);
  return new Response(null, { status: response.status, headers: response.headers });
}
