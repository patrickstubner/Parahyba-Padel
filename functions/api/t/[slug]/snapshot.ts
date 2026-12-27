import { handlePublishTournamentSnapshot } from '../../../lib/tournaments.ts';
import type { PagesContext } from '../../../types.ts';

export async function onRequestPut(context: PagesContext): Promise<Response> {
  return handlePublishTournamentSnapshot(context);
}
