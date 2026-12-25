import { handleAdminLogin, handleAdminLogout, handleAdminSessionGet } from '../../lib/adminAuth.ts';
import { methodNotAllowed } from '../../lib/http.ts';
import type { PagesContext } from '../../types.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleAdminSessionGet(context);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleAdminLogin(context);
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  return handleAdminLogout(context);
}

export async function onRequestPut(): Promise<Response> {
  return methodNotAllowed();
}
