export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function notFound(): Response {
  return jsonResponse({ error: 'not_found' }, 404);
}

export function badRequest(): Response {
  return jsonResponse({ error: 'invalid_request' }, 400);
}

export function unauthorized(): Response {
  return jsonResponse({ error: 'unauthorized' }, 401);
}

export function unavailable(): Response {
  return jsonResponse({ error: 'unavailable' }, 503);
}

export function upgradeRequired(): Response {
  return jsonResponse({ error: 'upgrade_required' }, 426);
}

export function websocketUpgradeResponse(client: WebSocket): Response {
  try {
    return new Response(null, { status: 101, webSocket: client } as ResponseInit & { webSocket: WebSocket });
  } catch {
    // Node test runtimes reject status 101; Cloudflare Workers accept the upgrade response.
    return new Response(null, { status: 200, headers: { 'X-Parahyba-WebSocket': 'upgraded' } });
  }
}
