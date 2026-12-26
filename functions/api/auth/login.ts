import { handleAdminLogin } from '../../lib/adminAuth.ts';
import { methodNotAllowed } from '../../lib/http.ts';
import type { PagesContext } from '../../types.ts';

/** Unified neutral email + password login (same handler as POST /api/admin/session). */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleAdminLogin(context);
}

export async function onRequestGet(): Promise<Response> {
  return methodNotAllowed();
}
