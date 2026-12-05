import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h } from 'vue'
import type { LibraryGame } from '@/emu'
import { createToasts, provideToasts } from './useToasts'

const setSeparated = vi.fn()
vi.mock('@/emu', () => ({
  emu: { library: { setSeparated: (...a: unknown[]) => setSeparated(...a) } },
}))
vi.mock('@/i18n/typed', () => ({
  useI18n: () => ({ t: (key: string, p?: { title: string }) => `${key}|${p?.title ?? ''}` }),
}))
vi.mock('@/i18n/labels', () => ({ errorText: () => 'failed' }))

import { useSeparateGame } from './useSeparateGame'

const game = { id: 'gba:ab', title: 'Pokemon' } as LibraryGame

function mount() {
  const toasts = createToasts()
  let run!: ReturnType<typeof useSeparateGame>
  const Child = defineComponent({
    setup() {
      run = useSeparateGame()
      return () => h('div')
    },
  })
  const app = createApp({
    setup() {
      provideToasts(toasts)
      return () => h(Child)
    },
  })
  app.mount(document.createElement('div'))
  return { toasts, run: (g: LibraryGame, s: boolean) => run(g, s) }
}

describe('useSeparateGame', () => {
  beforeEach(() => {
    setSeparated.mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('toasts on separating and on regrouping', async () => {
    setSeparated.mockResolvedValue(undefined)
    const { toasts, run } = mount()
    expect(await run(game, true)).toBe(true)
    expect(await run(game, false)).toBe(true)
    expect(toasts.list.value.map(t => t.text)).toEqual([
      'library.toast.separated|Pokemon',
      'library.toast.regrouped|Pokemon',
    ])
  })

  it('shows the error and no success toast when it fails', async () => {
    setSeparated.mockRejectedValue(new Error('x'))
    const { toasts, run } = mount()
    expect(await run(game, true)).toBe(false)
    expect(toasts.list.value.map(t => t.text)).toEqual(['failed'])
  })
})
