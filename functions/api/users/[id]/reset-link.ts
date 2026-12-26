import { handleCreateResetLink } from '../../../lib/users.ts';
import { methodNotAllowed } from '../../../lib/http.ts';
import type { PagesContext } from '../../../types.ts';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleCreateResetLink(context);
}

export async function onRequestGet(): Promise<Response> {
  return methodNotAllowed();
}
