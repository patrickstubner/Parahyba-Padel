import { handleDeleteTournament } from '../../lib/tournaments.ts';
import { methodNotAllowed } from '../../lib/http.ts';
import type { PagesContext } from '../../types.ts';

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  return handleDeleteTournament(context);
}

export async function onRequestGet(): Promise<Response> {
  return methodNotAllowed();
}
