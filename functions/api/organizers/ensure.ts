import { handleEnsure } from '../../lib/organizers.ts';
import { methodNotAllowed } from '../../lib/http.ts';
import type { PagesContext } from '../../types.ts';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleEnsure(context);
}

export async function onRequestGet(): Promise<Response> {
  return methodNotAllowed();
}
