import { buildPublicTournamentResponse } from '../../lib/publicTournament.ts';
import type { PagesContext } from '../../types.ts';

function slugFrom(context: PagesContext): string {
  const raw = context.params?.slug;
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return buildPublicTournamentResponse(
    context.env,
    slugFrom(context),
    context.request.headers.get('If-None-Match'),
    context.request,
  );
}

export async function onRequestHead(context: PagesContext): Promise<Response> {
  const response = await buildPublicTournamentResponse(
    context.env,
    slugFrom(context),
    context.request.headers.get('If-None-Match'),
    context.request,
  );
  return new Response(null, { status: response.status, headers: response.headers });
}
