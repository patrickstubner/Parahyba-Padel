import { handlePasswordResetConfirm } from '../../../lib/users.ts';
import { methodNotAllowed } from '../../../lib/http.ts';
import type { PagesContext } from '../../../types.ts';

/** Consume a one-time setup/reset token and set the new password. Token travels only in the JSON body. */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handlePasswordResetConfirm(context);
}

export async function onRequestGet(): Promise<Response> {
  return methodNotAllowed();
}
