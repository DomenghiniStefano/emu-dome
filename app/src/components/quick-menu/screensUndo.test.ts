import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import type { GameInfo, ScreenStatus } from '@/emu'
import ScreenCardView from './ScreenCard.vue'
import ScreenPicks from './ScreenPicks.vue'
import ScreensGamePage from './ScreensGamePage.vue'

const bridge = vi.hoisted(() => ({
  set: vi.fn(),
  reset: vi.fn(),
  setLayout: vi.fn(),
  notify: vi.fn(),
  failWith: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: {
    screens: { setLayout: bridge.setLayout },
    settings: {
      gameScope: async () => ({ level: 'game', console: 'nds', game: 'nds:01' }),
      schema: async () => ({
        entries: ['video.filter', 'fx.fxpick', 'screens.cycle'].map(key => ({ key, page: 'p' })),
      }),
      page: async () => [
        { key: 'video.filter', value: 'none', source: 'default' },
        { key: 'fx.fxpick', value: 'none', source: 'default' },
        { key: 'screens.cycle', value: ['topBottom', 'sideBySide'], source: 'default' },
      ],
      set: bridge.set,
      reset: bridge.reset,
      onChanged: async () => () => {},
    },
  },
}))
vi.mock('@/composables/useToasts', () => ({
  useToasts: () => ({ notify: bridge.notify }),
  useErrorSink: () => bridge.failWith,
}))

const global = { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } }
const game = { id: 'nds:01', consoleId: 'nds' } as unknown as GameInfo
const screens = {
  dualScreen: true,
  phonePlacement: false,
  layout: 'topBottom',
  cycle: ['topBottom', 'sideBySide'],
} as unknown as ScreenStatus

async function page() {
  const w = mount(ScreensGamePage, { props: { game, schema: null, screens }, global })
  await flushPromises()
  return w
}
const undo = () => bridge.notify.mock.lastCall![1].action.run()

beforeEach(() => {
  vi.clearAllMocks()
  bridge.set.mockResolvedValue(undefined)
  bridge.reset.mockResolvedValue(undefined)
  bridge.setLayout.mockResolvedValue(undefined)
})
afterEach(() => expect(bridge.failWith).not.toHaveBeenCalled())

describe('G09 «Undo»', () => {
  it('puts the layout back once the page is gone', async () => {
    const w = await page()
    w.findComponent(ScreenCardView).props('card').next!()
    await flushPromises()
    expect(w.emitted('layout')).toEqual([['sideBySide']])
    w.unmount()
    undo()
    await flushPromises()
    expect(bridge.setLayout).toHaveBeenCalledWith('topBottom')
  })

  it('reverts both of two changes made before the first write returned', async () => {
    const w = await page()
    const held: (() => void)[] = []
    bridge.set.mockImplementation(() => new Promise<void>(r => held.push(r)))
    const picks = w.findComponent(ScreenPicks)
    picks.vm.$emit('pick', 'soft')
    await flushPromises()
    picks.vm.$emit('pick', 'lcd')
    await flushPromises()
    while (held.length) {
      held.shift()!()
      await flushPromises()
    }
    undo()
    await flushPromises()
    expect(bridge.reset.mock.calls.map(c => c[0]).sort()).toEqual(['fx.fxpick', 'video.filter'])
    w.unmount()
  })
})
