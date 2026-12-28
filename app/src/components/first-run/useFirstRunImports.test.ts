import { beforeEach, describe, expect, it, vi } from 'vitest'
import { library } from '@/lib/library'
import { useFirstRunImports } from './useFirstRunImports'

const bridge = vi.hoisted(() => ({ importFolder: vi.fn(), importMany: vi.fn() }))
vi.mock('@/emu', () => ({
  emu: { saves: { importFolder: bridge.importFolder, importMany: bridge.importMany } },
}))

const found = (matches: string[]) => ({ folder: 'F', found: matches.length + 1, matches })

beforeEach(() => {
  vi.clearAllMocks()
  library.games = [{ id: 'nds:1' }, { id: 'gba:2' }] as never
  bridge.importMany.mockResolvedValue(2)
})

describe('useFirstRunImports', () => {
  it('imports the matching saves of the folder picked at once, and says how many', async () => {
    const onError = vi.fn()
    const imports = useFirstRunImports(onError)
    bridge.importFolder.mockResolvedValueOnce(found(['a', 'b']))
    await imports.pick('desmume')
    expect(bridge.importFolder).toHaveBeenCalledWith('desmume', ['nds:1', 'gba:2'])
    expect(bridge.importMany).toHaveBeenCalledWith('F', ['a', 'b'])
    expect(imports.imported.value).toEqual({ desmume: 2, any: null })
    expect(imports.last.value).toEqual({ what: 'desmume', n: 2 })
    expect(imports.any.value).toBe(true)
    expect(onError).not.toHaveBeenCalled()
  })

  it('a folder with nothing for the library imports nothing and says none', async () => {
    const imports = useFirstRunImports(vi.fn())
    bridge.importFolder.mockResolvedValueOnce(found([]))
    await imports.pick('any')
    expect(bridge.importMany).not.toHaveBeenCalled()
    expect(imports.imported.value.any).toBe(0)
    expect(imports.any.value).toBe(false)
  })

  it('a picker closed changes nothing; a failure is reported and frees the rows', async () => {
    const onError = vi.fn()
    const imports = useFirstRunImports(onError)
    bridge.importFolder.mockResolvedValueOnce(null)
    await imports.pick('any')
    expect(imports.imported.value.any).toBeNull()
    bridge.importFolder.mockRejectedValueOnce({ code: 'io' })
    await imports.pick('any')
    expect(onError).toHaveBeenCalledWith({ code: 'io' })
    expect(imports.running.value).toBeNull()
  })

  it('one row at a time: a second pick while one runs is ignored', async () => {
    const imports = useFirstRunImports(vi.fn())
    let answer!: (v: unknown) => void
    bridge.importFolder.mockReturnValueOnce(new Promise(r => (answer = r)))
    const first = imports.pick('desmume')
    expect(imports.running.value).toBe('desmume')
    await imports.pick('any')
    expect(bridge.importFolder).toHaveBeenCalledOnce()
    answer(null)
    await first
    expect(imports.running.value).toBeNull()
  })
})
