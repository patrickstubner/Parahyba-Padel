import { applySecurityHeaders } from './lib/headers.ts';

interface MiddlewareContext {
  next: () => Promise<Response>;
}

function isWebSocketUpgradeResponse(response: Response): boolean {
  return response.status === 101 || Boolean((response as Response & { webSocket?: unknown }).webSocket);
}

export async function onRequest(context: MiddlewareContext): Promise<Response> {
  const response = await context.next();
  if (isWebSocketUpgradeResponse(response)) {
    return response;
  }
  const headers = applySecurityHeaders(new Headers(response.headers));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
