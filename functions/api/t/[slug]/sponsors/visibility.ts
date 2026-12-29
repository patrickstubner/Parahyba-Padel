import { handleTournamentSponsorVisibility } from '../../../../lib/sponsorApi.ts';
import type { PagesContext } from '../../../../types.ts';

export async function onRequestPut(context: PagesContext): Promise<Response> {
  return handleTournamentSponsorVisibility(context);
}
