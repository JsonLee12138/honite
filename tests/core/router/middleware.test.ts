import { describe, expect, it, vi } from 'vitest';
import { collectCascade } from '../../../core/router/middleware';

describe('collectCascade', () => {
  it('collects middleware from parent directories', async () => {
    const load = vi.fn().mockResolvedValue({ default: vi.fn() });
    const exists = vi.fn().mockResolvedValue(true);

    const middlewares = await collectCascade(
      '/project/src/api/users/[id].ts',
      '/project/src/api',
      load,
      exists,
    );

    expect(exists).toHaveBeenCalledWith('/project/src/api/middleware.ts');
    expect(exists).toHaveBeenCalledWith('/project/src/api/users/middleware.ts');
    expect(middlewares).toHaveLength(2);
  });

  it('skips non-existent middleware files', async () => {
    const load = vi.fn();
    const exists = vi.fn().mockResolvedValue(false);

    const middlewares = await collectCascade(
      '/project/src/api/hello.ts',
      '/project/src/api',
      load,
      exists,
    );

    expect(middlewares).toHaveLength(0);
    expect(load).not.toHaveBeenCalled();
  });

  it('returns middleware in correct execution order (root first)', async () => {
    const rootMw = vi.fn();
    const usersMw = vi.fn();
    const load = vi
      .fn()
      .mockResolvedValueOnce({ default: rootMw })
      .mockResolvedValueOnce({ default: usersMw });
    const exists = vi.fn().mockResolvedValue(true);

    const middlewares = await collectCascade(
      '/project/src/api/users/[id].ts',
      '/project/src/api',
      load,
      exists,
    );

    expect(middlewares[0]).toBe(rootMw);
    expect(middlewares[1]).toBe(usersMw);
  });
});
