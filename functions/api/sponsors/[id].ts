import { handleClubSponsorDelete, handleClubSponsorPatch } from '../../lib/sponsorApi.ts';
import type { PagesContext } from '../../types.ts';

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  return handleClubSponsorPatch(context);
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  return handleClubSponsorDelete(context);
}
