import { handlePhotoSign } from '../../../../lib/photoApi.ts';
import { methodNotAllowed } from '../../../../lib/http.ts';
import type { PagesContext } from '../../../../types.ts';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handlePhotoSign(context);
}

export async function onRequest(context: PagesContext): Promise<Response> {
  if (context.request.method === 'POST') return handlePhotoSign(context);
  return methodNotAllowed();
}
