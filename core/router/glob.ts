/**
 * Wraps import.meta.glob in its own module so it can be mocked in tests.
 * import.meta.glob is a Vite compile-time transform that cannot be stubbed at runtime.
 * By isolating it here, vi.mock() can replace this module in tests.
 */
export function globModules(_pattern?: string): Record<string, unknown> {
  return import.meta.glob('/src/api/**/*.{ts,tsx}', { eager: true }) as Record<string, unknown>
}
