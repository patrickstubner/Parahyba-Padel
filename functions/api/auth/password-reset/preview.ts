import { handlePasswordResetPreview } from '../../../lib/users.ts';
import { methodNotAllowed } from '../../../lib/http.ts';
import type { PagesContext } from '../../../types.ts';

/** Read-only check of a one-time setup/reset token. Never consumes the token. */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handlePasswordResetPreview(context);
}

export async function onRequestGet(): Promise<Response> {
  return methodNotAllowed();
}
