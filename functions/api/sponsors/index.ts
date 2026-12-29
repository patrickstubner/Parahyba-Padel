import { handleClubSponsorCreate, handleClubSponsorsGet } from '../../lib/sponsorApi.ts';
import type { PagesContext } from '../../types.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleClubSponsorsGet(context);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleClubSponsorCreate(context);
}
