import { handleClubSponsorSign } from '../../lib/sponsorApi.ts';
import type { PagesContext } from '../../types.ts';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleClubSponsorSign(context);
}
