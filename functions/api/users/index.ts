import { handleCreateUser, handleListUsers } from '../../lib/users.ts';
import { methodNotAllowed } from '../../lib/http.ts';
import type { PagesContext } from '../../types.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleListUsers(context);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleCreateUser(context);
}

export async function onRequestPut(): Promise<Response> {
  return methodNotAllowed();
}

export async function onRequestDelete(): Promise<Response> {
  return methodNotAllowed();
}
