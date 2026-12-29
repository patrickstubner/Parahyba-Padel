import { handleTournamentSponsorCreate, handleTournamentSponsorsGet } from '../../../../lib/sponsorApi.ts';
import type { PagesContext } from '../../../../types.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleTournamentSponsorsGet(context);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleTournamentSponsorCreate(context);
}
