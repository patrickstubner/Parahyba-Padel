import { handleCreateTournament, handleListTournaments } from '../../lib/tournaments.ts';
import { methodNotAllowed } from '../../lib/http.ts';
import type { PagesContext } from '../../types.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleListTournaments(context);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleCreateTournament(context);
}

export async function onRequestDelete(): Promise<Response> {
  return methodNotAllowed();
}
