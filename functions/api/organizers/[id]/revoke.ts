import { handleRevokeOrganizer } from '../../../lib/organizers.ts';
import { methodNotAllowed } from '../../../lib/http.ts';
import type { PagesContext } from '../../../types.ts';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleRevokeOrganizer(context);
}

export async function onRequestGet(): Promise<Response> {
  return methodNotAllowed();
}
