import type { Dirent } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { toRoutePattern } from './path';

/**
 * Recursively scan apiDir and return absolute paths of route files.
 *
 * Excludes:
 *  - middleware.ts (handled separately by cascading collector)
 *  - files/dirs starting with `_` (convention for non-route helpers)
 *
 * Result is sorted: shorter paths first, static segments before dynamic.
 */
export async function scanApiFiles(apiDir: string): Promise<string[]> {
  const files: string[] = [];
  await walk(apiDir, files);

  return files
    .filter(abs => toRoutePattern(abs, apiDir) !== null)
    .sort((a, b) => {
      const pa = toRoutePattern(a, apiDir)!;
      const pb = toRoutePattern(b, apiDir)!;
      return compareRouteSpecificity(pa, pb);
    });
}

async function walk(dir: string, out: string[]): Promise<void> {
  let entries: Dirent[];
  try {
    entries = (await readdir(dir, {
      withFileTypes: true,
    })) as unknown as Dirent[];
  }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT')
      return;
    throw err;
  }

  for (const entry of entries) {
    if (entry.name.startsWith('_'))
      continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(full, out);
    }
    else if (entry.isFile() && /\.tsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
}

function compareRouteSpecificity(a: string, b: string): number {
  const segsA = a.split('/').filter(Boolean);
  const segsB = b.split('/').filter(Boolean);

  if (segsA.length !== segsB.length)
    return segsA.length - segsB.length;

  for (let i = 0; i < segsA.length; i++) {
    const aIsDynamic = segsA[i].startsWith(':');
    const bIsDynamic = segsB[i].startsWith(':');
    if (aIsDynamic !== bIsDynamic)
      return aIsDynamic ? 1 : -1;
  }

  return a.localeCompare(b);
}
