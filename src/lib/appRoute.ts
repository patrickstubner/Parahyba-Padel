import { isValidSlug } from '../../functions/lib/validation.ts';

export type AppRoute =
  | { kind: 'app' }
  | { kind: 'admin' }
  | { kind: 'spectator'; slug: string }
  | { kind: 'spectator-missing' }
  | { kind: 'tv'; slug: string }
  | { kind: 'tv-missing' }
  | { kind: 'invite'; slug: string }
  | { kind: 'invite-missing' };

const SPECTATOR_PATH = /^\/t\/([^/]+)\/?$/;
const INVITE_PATH = /^\/t\/([^/]+)\/einladen\/?$/;
const TV_PATH = /^\/tv\/([^/]+)\/?$/;

function parsePublicSlug(raw: string, missing: 'spectator-missing' | 'tv-missing', ok: 'spectator' | 'tv'): AppRoute {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return { kind: missing };
  }
  const slug = decoded.trim().toLowerCase();
  if (!isValidSlug(slug)) {
    return { kind: missing };
  }
  return { kind: ok, slug };
}

export function parseAppRoute(pathname: string): AppRoute {
  if (typeof pathname !== 'string') {
    return { kind: 'app' };
  }
  if (pathname === '/admin' || pathname === '/admin/') {
    return { kind: 'admin' };
  }
  const tvMatch = TV_PATH.exec(pathname);
  if (tvMatch?.[1]) {
    return parsePublicSlug(tvMatch[1], 'tv-missing', 'tv');
  }
  const inviteMatch = INVITE_PATH.exec(pathname);
  if (inviteMatch?.[1]) {
    const parsed = parsePublicSlug(inviteMatch[1], 'spectator-missing', 'spectator');
    return parsed.kind === 'spectator' ? { kind: 'invite', slug: parsed.slug } : { kind: 'invite-missing' };
  }
  const match = SPECTATOR_PATH.exec(pathname);
  const raw = match?.[1];
  if (!raw) {
    return { kind: 'app' };
  }
  return parsePublicSlug(raw, 'spectator-missing', 'spectator');
}

export function spectatorPath(slug: string): string {
  return `/t/${slug}`;
}

export function tvPath(slug: string): string {
  return `/tv/${slug}`;
}

export function tvUrl(slug: string, origin = typeof window === 'undefined' ? '' : window.location.origin): string {
  return `${origin}${tvPath(slug)}`;
}

export function spectatorUrl(slug: string, origin = typeof window === 'undefined' ? '' : window.location.origin): string {
  return `${origin}${spectatorPath(slug)}`;
}
