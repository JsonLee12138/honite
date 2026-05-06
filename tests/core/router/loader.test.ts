import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createModuleLoader } from '../../../core/router/loader'
import { globModules } from '../../../core/router/glob'

vi.mock('../../../core/router/glob', () => ({
  globModules: vi.fn(),
}))

const mockedGlob = vi.mocked(globModules)

describe('createModuleLoader', () => {
  beforeEach(() => {
    mockedGlob.mockReset()
  })

  it('returns vite loader when vite server provided', async () => {
    const mockVite = {
      ssrLoadModule: vi.fn().mockResolvedValue({ GET: vi.fn() })
    } as any

    const loader = createModuleLoader(mockVite)
    const mod = await loader('/project/src/api/hello.ts')

    expect(mockVite.ssrLoadModule).toHaveBeenCalledWith('/project/src/api/hello.ts')
    expect(mod.GET).toBeDefined()
  })

  it('returns glob loader when no vite server', async () => {
    mockedGlob.mockReturnValue({
      '/src/api/hello.ts': { GET: 'hello-handler' }
    })

    const loader = createModuleLoader(undefined)
    const mod = await loader('/project/src/api/hello.ts')
    expect(mod.GET).toBe('hello-handler')
  })

  it('throws when glob key not found in prod', async () => {
    mockedGlob.mockReturnValue({})

    const loader = createModuleLoader(undefined)
    await expect(loader('/project/src/api/missing.ts')).rejects.toThrow('missing')
  })
})
