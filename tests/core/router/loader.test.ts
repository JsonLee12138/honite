import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createModuleLoader } from '../../../core/router/loader';

describe('createModuleLoader', () => {
  describe('dev (vite)', () => {
    it('delegates to vite.ssrLoadModule', async () => {
      const ssrLoadModule = vi.fn().mockResolvedValue({ GET: 'handler' });
      const loader = createModuleLoader({ ssrLoadModule });

      const mod = await loader('/project/src/api/hello.ts');

      expect(ssrLoadModule).toHaveBeenCalledWith('/project/src/api/hello.ts');
      expect(mod.GET).toBe('handler');
    });
  });

  describe('prod (native dynamic import)', () => {
    let dir: string;
    let helloPath: string;

    beforeAll(async () => {
      dir = await mkdtemp(join(tmpdir(), 'fs-router-loader-'));
      helloPath = join(dir, 'hello.mjs');
      await writeFile(helloPath, 'export const GET = \'hello-handler\'\n');
    });

    afterAll(async () => {
      await rm(dir, { recursive: true, force: true });
    });

    it('imports module by absolute path', async () => {
      const loader = createModuleLoader();
      const mod = await loader(helloPath);
      expect(mod.GET).toBe('hello-handler');
    });

    it('throws on missing file', async () => {
      const loader = createModuleLoader();
      await expect(loader(join(dir, '__missing__.mjs'))).rejects.toThrow();
    });
  });
});
