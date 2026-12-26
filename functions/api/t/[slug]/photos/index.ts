import { handlePhotoCreate, handlePhotosGet } from '../../../../lib/photoApi.ts';
import { methodNotAllowed } from '../../../../lib/http.ts';
import type { PagesContext } from '../../../../types.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handlePhotosGet(context);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handlePhotoCreate(context);
}

export async function onRequest(context: PagesContext): Promise<Response> {
  if (context.request.method === 'GET') return handlePhotosGet(context);
  if (context.request.method === 'POST') return handlePhotoCreate(context);
  return methodNotAllowed();
}
