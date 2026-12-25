import type { AppRoute } from './appRoute.ts';

export function isPublicReadOnlyRoute(route: AppRoute): boolean {
  return route.kind === 'spectator' || route.kind === 'spectator-missing' || route.kind === 'tv' || route.kind === 'tv-missing';
}

export function publicRouteSlug(route: AppRoute): string | null {
  return route.kind === 'spectator' || route.kind === 'tv' ? route.slug : null;
}
