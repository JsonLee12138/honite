import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toRoutePattern } from '../../../core/router/path';
import { scanApiFiles } from '../../../core/router/scan';

let apiDir: string;

beforeAll(async () => {
  apiDir = await mkdtemp(join(tmpdir(), 'fs-router-scan-'));

  // Create a representative fixture tree
  await writeFile(join(apiDir, 'hello.ts'), '');
  await writeFile(join(apiDir, 'middleware.ts'), '');

  await mkdir(join(apiDir, 'users'));
  await writeFile(join(apiDir, 'users/index.ts'), '');
  await writeFile(join(apiDir, 'users/[id].ts'), '');
  await writeFile(join(apiDir, 'users/me.ts'), '');
  await writeFile(join(apiDir, 'users/middleware.ts'), '');
  await writeFile(join(apiDir, 'users/_store.ts'), '');

  await mkdir(join(apiDir, '_internal'));
  await writeFile(join(apiDir, '_internal/secret.ts'), '');
});

afterAll(async () => {
  await rm(apiDir, { recursive: true, force: true });
});

describe('scanApiFiles', () => {
  it('returns absolute paths for route files only', async () => {
    const files = await scanApiFiles(apiDir);
    const rels = files.map(f => f.replace(`${apiDir}/`, ''));

    expect(rels).toContain('hello.ts');
    expect(rels).toContain('users/index.ts');
    expect(rels).toContain('users/[id].ts');
    expect(rels).toContain('users/me.ts');
  });

  it('excludes middleware.ts files', async () => {
    const files = await scanApiFiles(apiDir);
    expect(files.every(f => !f.endsWith('middleware.ts'))).toBe(true);
  });

  it('excludes underscore-prefixed files and directories', async () => {
    const files = await scanApiFiles(apiDir);
    expect(files.every(f => !f.includes('/_'))).toBe(true);
  });

  it('sorts static routes before dynamic', async () => {
    const files = await scanApiFiles(apiDir);
    const usersRoutes = files
      .map(f => toRoutePattern(f, apiDir)!)
      .filter(p => p.startsWith('/users'));
    expect(usersRoutes).toEqual(['/users', '/users/me', '/users/:id']);
  });

  it('returns [] when apiDir does not exist', async () => {
    const files = await scanApiFiles(join(apiDir, '__missing__'));
    expect(files).toEqual([]);
  });
});
