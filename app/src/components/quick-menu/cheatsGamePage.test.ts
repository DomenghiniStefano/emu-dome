import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import type { Cheat } from '@/emu'
import CheatsGamePage from './CheatsGamePage.vue'
import { settle } from '@/design-system/components/navHarness'

const cheats: Cheat[] = [
  { name: 'Money', code: 'AAAA', enabled: false, format: 'auto' as const },
  { name: 'Lives', code: 'BBBB', enabled: false, format: 'auto' as const },
] as Cheat[]
const set = vi.fn<(id: string, list: Cheat[]) => Promise<Cheat[]>>()
vi.mock('@/emu', () => ({
  emu: {
    cheats: {
      get: () => Promise.resolve({ supported: true, formats: ['auto'], cheats }),
      set: (id: string, list: Cheat[]) => set(id, list),
    },
  },
}))

const global = { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } }
let mounted: VueWrapper | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
  set.mockReset()
})

describe('«Trucchi» in game', () => {
  it('two quick switches keep both: the second save starts from the first', async () => {
    // The backend answers late: both presses come before the first answer.
    const answers: ((v: Cheat[]) => void)[] = []
    set.mockImplementation((_id, list) => new Promise(r => answers.push(() => r(list))))
    const w = mount(CheatsGamePage, {
      props: { gameId: 'gba:01' },
      global,
      attachTo: document.body,
    })
    mounted = w
    await settle()
    const switches = w.findAll('[role="switch"]')
    expect(switches).toHaveLength(2)
    await switches[0]!.trigger('click')
    await switches[1]!.trigger('click')
    answers.shift()?.([])
    await settle()
    answers.shift()?.([])
    await settle()
    expect(set).toHaveBeenCalledTimes(2)
    expect(set.mock.calls[1]![1].map(c => c.enabled)).toEqual([true, true])
  })
})
