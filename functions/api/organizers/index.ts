import { handleCreateInvite, handleListOrganizers } from '../../lib/organizers.ts';
import type { PagesContext } from '../../types.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleListOrganizers(context);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleCreateInvite(context);
}
