import type { Id } from './types';

export type Route = { name: 'overview' } | { name: 'list'; id: Id };

const LIST_PATTERN = /^#\/liste\/([^/?#]+)\/?$/;

export function parseHash(hash: string): Route {
  const match = LIST_PATTERN.exec(hash);
  if (match) {
    try {
      const id = decodeURIComponent(match[1]).trim();
      if (id) return { name: 'list', id };
    } catch {
      // malformed escape sequence: fall back to the overview
    }
  }
  return { name: 'overview' };
}

export function routeToHash(route: Route): string {
  return route.name === 'list' ? `#/liste/${encodeURIComponent(route.id)}` : '#/';
}
