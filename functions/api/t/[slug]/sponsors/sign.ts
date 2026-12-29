import { handleTournamentSponsorSign } from '../../../../lib/sponsorApi.ts';
import type { PagesContext } from '../../../../types.ts';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleTournamentSponsorSign(context);
}
