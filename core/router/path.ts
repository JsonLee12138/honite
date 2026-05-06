import { relative, sep } from 'node:path';

export function toRoutePattern(
  filePath: string,
  apiDir: string,
): string | null {
  const rel = relative(apiDir, filePath);

  if (rel.endsWith('/middleware.ts') || rel === 'middleware.ts')
    return null;

  const segments = rel.split(sep);
  if (segments.some(s => s.startsWith('_')))
    return null;

  const withoutExt = rel.replace(/\.(ts|tsx)$/, '');
  const withoutIndex = withoutExt.replace(/\/index$/, '');

  const pattern = withoutIndex
    .replace(/\([^)]+\)\//g, '')
    .replace(/\([^)]+\)$/g, '')
    .replace(/\[\.\.\.(\w+)\]/g, ':$1+')
    .replace(/\[(\w+)\]/g, ':$1');

  return `/${pattern}`;
}
