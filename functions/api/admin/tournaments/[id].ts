import { handleAdminDeleteTournament } from '../../../lib/tournaments.ts';
import { methodNotAllowed } from '../../../lib/http.ts';
import type { PagesContext } from '../../../types.ts';

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  return handleAdminDeleteTournament(context);
}

export async function onRequestGet(): Promise<Response> {
  return methodNotAllowed();
}
