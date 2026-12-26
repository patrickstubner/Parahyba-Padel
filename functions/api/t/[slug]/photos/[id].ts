import { handlePhotoDelete, handlePhotoPatch } from '../../../../lib/photoApi.ts';
import { methodNotAllowed } from '../../../../lib/http.ts';
import type { PagesContext } from '../../../../types.ts';

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  return handlePhotoPatch(context);
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  return handlePhotoDelete(context);
}

export async function onRequest(context: PagesContext): Promise<Response> {
  if (context.request.method === 'PATCH') return handlePhotoPatch(context);
  if (context.request.method === 'DELETE') return handlePhotoDelete(context);
  return methodNotAllowed();
}
