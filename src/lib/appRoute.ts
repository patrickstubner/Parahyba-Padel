import { isValidSlug } from '../../functions/lib/validation.ts';

export type AppRoute = { kind: 'app' } | { kind: 'spectator'; slug: string } | { kind: 'spectator-missing' };

const SPECTATOR_PATH = /^\/t\/([^/]+)\/?$/;

export function parseAppRoute(pathname: string): AppRoute {
  if (typeof pathname !== 'string') {
    return { kind: 'app' };
  }
  const match = SPECTATOR_PATH.exec(pathname);
  const raw = match?.[1];
  if (!raw) {
    return { kind: 'app' };
  }
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return { kind: 'spectator-missing' };
  }
  const slug = decoded.trim().toLowerCase();
  if (!isValidSlug(slug)) {
    return { kind: 'spectator-missing' };
  }
  return { kind: 'spectator', slug };
}

export function spectatorPath(slug: string): string {
  return `/t/${slug}`;
}

export function spectatorUrl(slug: string, origin = typeof window === 'undefined' ? '' : window.location.origin): string {
  return `${origin}${spectatorPath(slug)}`;
}
