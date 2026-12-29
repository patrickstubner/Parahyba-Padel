import { handleClubSponsorReorder } from '../../lib/sponsorApi.ts';
import type { PagesContext } from '../../types.ts';

export async function onRequestPut(context: PagesContext): Promise<Response> {
  return handleClubSponsorReorder(context);
}
