const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSlug(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 80 && SLUG_PATTERN.test(value);
}

export function parseLiveSyncPath(
  pathname: string,
): { kind: 'ws' | 'publish' | 'disconnect'; slug: string } | { kind: 'invalid-slug' } | null {
  const ws = /^\/ws\/t\/([^/]+)\/?$/.exec(pathname);
  const publish = /^\/internal\/t\/([^/]+)\/publish\/?$/.exec(pathname);
  const disconnect = /^\/internal\/t\/([^/]+)\/disconnect\/?$/.exec(pathname);
  const raw = ws?.[1] ?? publish?.[1] ?? disconnect?.[1];
  if (!raw) {
    return null;
  }
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return { kind: 'invalid-slug' };
  }
  const slug = decoded.trim().toLowerCase();
  if (!isValidSlug(slug)) {
    return { kind: 'invalid-slug' };
  }
  if (ws) {
    return { kind: 'ws', slug };
  }
  return { kind: disconnect ? 'disconnect' : 'publish', slug };
}
