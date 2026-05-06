import { describe, it, expect, vi, beforeEach } from 'vitest'
import { scanApiFiles } from '../../../core/router/scan'
import { globModules } from '../../../core/router/glob'

vi.mock('../../../core/router/glob', () => ({
  globModules: vi.fn(),
}))

const mockedGlob = vi.mocked(globModules)

describe('scanApiFiles', () => {
  const apiDir = '/project/src/api'

  beforeEach(() => {
    mockedGlob.mockReset()
  })

  it('scans ts/tsx files from api directory', async () => {
    mockedGlob.mockReturnValue({
      '/src/api/hello.ts': {},
      '/src/api/users/index.ts': {},
      '/src/api/users/[id].ts': {},
    })

    const files = await scanApiFiles(apiDir, '/src/api')
    expect(files).toHaveLength(3)
  })

  it('excludes middleware.ts files', async () => {
    mockedGlob.mockReturnValue({
      '/src/api/hello.ts': {},
      '/src/api/middleware.ts': {},
      '/src/api/users/middleware.ts': {},
    })

    const files = await scanApiFiles(apiDir, '/src/api')
    expect(files).toHaveLength(1)
    expect(files[0]).toContain('hello.ts')
  })

  it('excludes underscore-prefixed files', async () => {
    mockedGlob.mockReturnValue({
      '/src/api/hello.ts': {},
      '/src/api/users/_store.ts': {},
    })

    const files = await scanApiFiles(apiDir, '/src/api')
    expect(files).toHaveLength(1)
  })

  it('sorts static routes before dynamic', async () => {
    mockedGlob.mockReturnValue({
      '/src/api/users/[id].ts': {},
      '/src/api/users/me.ts': {},
      '/src/api/users/index.ts': {},
    })

    const files = await scanApiFiles(apiDir, '/src/api')
    const { toRoutePattern } = await import('../../../core/router/path')
    const patterns = files.map(f => {
      return toRoutePattern(f.replace('/src/', '/project/src/'), apiDir)
    })
    expect(patterns).toEqual(['/users', '/users/me', '/users/:id'])
  })
})
