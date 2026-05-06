import { describe, expect, it } from 'vitest';
import { toRoutePattern } from '../../../core/router/path';

describe('toRoutePattern', () => {
  const apiDir = '/project/src/api';

  it('converts index file to base path', () => {
    expect(toRoutePattern('/project/src/api/hello.ts', apiDir)).toBe('/hello');
  });

  it('converts nested index to parent path', () => {
    expect(toRoutePattern('/project/src/api/users/index.ts', apiDir)).toBe(
      '/users',
    );
  });

  it('converts [id] to :id', () => {
    expect(toRoutePattern('/project/src/api/users/[id].ts', apiDir)).toBe(
      '/users/:id',
    );
  });

  it('converts [...slug] to :slug+', () => {
    expect(toRoutePattern('/project/src/api/posts/[...slug].ts', apiDir)).toBe(
      '/posts/:slug+',
    );
  });

  it('removes (group) segments', () => {
    expect(
      toRoutePattern('/project/src/api/(internal)/health.ts', apiDir),
    ).toBe('/health');
  });

  it('handles nested (group) segments', () => {
    expect(
      toRoutePattern('/project/src/api/(internal)/users/[id].ts', apiDir),
    ).toBe('/users/:id');
  });

  it('handles mixed patterns', () => {
    expect(
      toRoutePattern(
        '/project/src/api/(v2)/posts/[id]/comments/[cid].ts',
        apiDir,
      ),
    ).toBe('/posts/:id/comments/:cid');
  });

  it('ignores underscore-prefixed files', () => {
    expect(
      toRoutePattern('/project/src/api/users/_store.ts', apiDir),
    ).toBeNull();
  });

  it('ignores middleware.ts files', () => {
    expect(
      toRoutePattern('/project/src/api/users/middleware.ts', apiDir),
    ).toBeNull();
  });

  it('strips .tsx extension', () => {
    expect(toRoutePattern('/project/src/api/hello.tsx', apiDir)).toBe('/hello');
  });
});
