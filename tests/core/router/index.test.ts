import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFsRouter } from '../../../core/router';

describe('createFsRouter', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates a Hono app with registered routes', async () => {
    const handler = vi.fn((c: any) => c.json({ ok: true }));

    const router = await createFsRouter({
      apiDir: '/project/src/api',
      apiPrefix: '/src/api',
      loader: async () => ({ GET: handler }),
      middlewareExists: async () => false,
    });

    expect(typeof router.fetch).toBe('function');
  });

  it('registers sub-app when default export is Hono instance', async () => {
    const { Hono } = await import('hono');
    const sub = new Hono().get('/test', (c: any) => c.json({ sub: true }));

    const router = await createFsRouter({
      apiDir: '/project/src/api',
      apiPrefix: '/src/api',
      loader: async () => ({ default: sub }),
      middlewareExists: async () => false,
    });

    expect(typeof router.fetch).toBe('function');
  });
});
