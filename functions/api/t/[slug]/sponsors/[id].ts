import { handleTournamentSponsorDelete, handleTournamentSponsorPatch } from '../../../../lib/sponsorApi.ts';
import type { PagesContext } from '../../../../types.ts';

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  return handleTournamentSponsorPatch(context);
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  return handleTournamentSponsorDelete(context);
}
