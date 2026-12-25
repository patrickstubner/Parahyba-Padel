export function isSameOriginRequest(request: Request): boolean {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin) {
    return origin === url.origin;
  }
  const referer = request.headers.get('Referer');
  if (!referer) {
    return false;
  }
  try {
    return new URL(referer).origin === url.origin;
  } catch {
    return false;
  }
}

export function clientIp(request: Request): string {
  const cf = request.headers.get('CF-Connecting-IP');
  if (cf && cf.trim()) {
    return cf.trim().slice(0, 64);
  }
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) {
      return first.slice(0, 64);
    }
  }
  return 'unknown';
}
