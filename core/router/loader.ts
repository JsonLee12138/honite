import type { RouteModule } from './types';
import { pathToFileURL } from 'node:url';

/**
 * Module loader for fs router.
 *
 * - dev: delegate to Vite's ssrLoadModule for HMR + on-demand transform.
 * - prod (Bun runs TS directly): native dynamic import with file:// URL,
 *   so absolute POSIX paths work cross-platform without ESM resolver quirks.
 */
export function createModuleLoader(vite?: {
  ssrLoadModule: (p: string) => Promise<unknown>;
}) {
  if (vite) {
    return async (absPath: string): Promise<RouteModule> => {
      return (await vite.ssrLoadModule(absPath)) as RouteModule;
    };
  }

  return async (absPath: string): Promise<RouteModule> => {
    const url = pathToFileURL(absPath).href;
    return (await import(/* @vite-ignore */ url)) as RouteModule;
  };
}
