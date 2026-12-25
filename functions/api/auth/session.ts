import { handleSession } from '../../lib/organizers.ts';
import type { PagesContext } from '../../types.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleSession(context);
}
