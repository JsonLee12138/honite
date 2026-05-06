import type { Middleware } from './types';
import { dirname, join } from 'node:path';

/**
 * Collect middleware files that cascade from the route's directory
 * up to (and including) the api root directory.
 *
 * For a route at `/project/src/api/users/[id].ts` with apiDir `/project/src/api`:
 * 1. /project/src/api/middleware.ts (root)
 * 2. /project/src/api/users/middleware.ts (parent)
 */
export async function collectCascade(
  routeFile: string,
  apiDir: string,
  loader: (path: string) => Promise<any>,
  exists: (path: string) => Promise<boolean>,
): Promise<Middleware[]> {
  const middlewares: Middleware[] = [];
  let dir = dirname(routeFile);

  // Walk up from route's directory to apiDir, collecting candidates
  const candidates: string[] = [];
  while (dir.startsWith(apiDir) && dir !== apiDir) {
    candidates.push(join(dir, 'middleware.ts'));
    dir = dirname(dir);
  }
  candidates.push(join(apiDir, 'middleware.ts'));

  // Reverse so root middleware is first (shallowest directory first)
  candidates.reverse();

  for (const mwPath of candidates) {
    if (await exists(mwPath)) {
      const mod = await loader(mwPath);
      if (mod.default) {
        middlewares.push(mod.default);
      }
    }
  }

  return middlewares;
}
