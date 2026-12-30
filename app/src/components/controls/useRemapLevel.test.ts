import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import type { LibraryGame } from '@/emu'
import { setErrorSink } from '@/lib/errors'
import { ScopeKind } from '@/design-system/components/scope-bar'
import { useRemapLevel } from './useRemapLevel'

const bindings = vi.hoisted(() => vi.fn())
const gameScope = vi.hoisted(() => vi.fn())
const readSetting = vi.hoisted(() => vi.fn())
vi.mock('@/emu', () => ({ emu: { controls: { bindings }, settings: { gameScope } } }))
vi.mock('@/lib/library', () => ({ library: { games: [] } }))
vi.mock('@/lib/settingsModel', async orig => ({
  ...(await orig<typeof import('@/lib/settingsModel')>()),
  readSetting,
}))
vi.mock('@/composables/useSettingsChanged', async orig => ({
  ...(await orig<typeof import('@/composables/useSettingsChanged')>()),
  useSettingsChanged: () => {},
}))

/** An answer that the test resolves when it wants. */
function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>(r => (resolve = r))
  return { promise, resolve }
}
const answer = (source: string) => ({
  remap: [{ button: 'a', source, default: source, changed: false }],
  combos: [],
  modifier: 'l3',
})
const flush = () => new Promise(r => setTimeout(r, 0))
const game = (id: string, console_: string) =>
  ({ id, console: console_, title: id }) as unknown as LibraryGame

function setup() {
  gameScope.mockResolvedValue(null)
  readSetting.mockResolvedValue({ value: [], source: 'default' })
  let state!: ReturnType<typeof useRemapLevel>
  mount(
    defineComponent({
      setup() {
        state = useRemapLevel({ family: () => 'xbox', game: () => null, onError: () => {} })
        return () => null
      },
    }),
  )
  return () => state
}

describe('useRemapLevel', () => {
  it('drops the answer of a voice left meanwhile (rule 7)', async () => {
    const first = deferred<ReturnType<typeof answer>>()
    const second = deferred<ReturnType<typeof answer>>()
    bindings.mockReset()
    bindings.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const state = setup()
    await flush()
    state().pickGame(game('gba:1', 'gba'))
    await nextTick()
    expect(bindings).toHaveBeenCalledTimes(2)

    second.resolve(answer('east'))
    await flush()
    first.resolve(answer('south'))
    await flush()
    expect(state().rows.value.map(r => r.source)).toEqual(['east'])
  })

  it('says when the open game cannot be asked, and goes on without it', async () => {
    bindings.mockReset()
    bindings.mockResolvedValue(answer('south'))
    const sink = vi.fn()
    setErrorSink(sink)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    gameScope.mockRejectedValueOnce('boom')
    const state = setup()
    await flush()
    expect(sink).toHaveBeenCalledWith('boom')
    expect(state().rows.value).toHaveLength(1)
    setErrorSink(null)
  })

  it('«Un gioco» puts the console back on the game’s', async () => {
    bindings.mockReset()
    bindings.mockResolvedValue(answer('south'))
    const state = setup()
    await flush()
    state().pickGame(game('gba:1', 'gba'))
    state().contextConsole.value = 'nds'
    state().setLevel(ScopeKind.Console)
    state().setLevel(ScopeKind.Game)
    expect(state().contextConsole.value).toBe('gba')
  })
})
