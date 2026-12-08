import { describe, expect, it } from 'vitest';
import { parseHash, routeToHash } from '../../src/lib/router';

describe('parseHash', () => {
  it.each(['', '#', '#/', '#/unbekannt', '#/liste', '#/liste/', '#/liste/a/b'])(
    'falls back to the overview for %j',
    (hash) => {
      expect(parseHash(hash)).toEqual({ name: 'overview' });
    },
  );

  it('recognises a list route', () => {
    expect(parseHash('#/liste/abc-123')).toEqual({ name: 'list', id: 'abc-123' });
  });

  it('accepts a trailing slash', () => {
    expect(parseHash('#/liste/abc/')).toEqual({ name: 'list', id: 'abc' });
  });

  it('falls back to the overview for malformed escapes', () => {
    expect(parseHash('#/liste/%E0%A4%A')).toEqual({ name: 'overview' });
  });

  it('round-trips ids through routeToHash', () => {
    const route = { name: 'list', id: 'a b/ü' } as const;
    expect(routeToHash(route)).toBe('#/liste/a%20b%2F%C3%BC');
    expect(parseHash(routeToHash(route))).toEqual(route);
  });

  it('builds the overview hash', () => {
    expect(routeToHash({ name: 'overview' })).toBe('#/');
  });
});
