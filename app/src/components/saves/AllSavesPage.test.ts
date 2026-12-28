// «Tutti i salvataggi», mounted: a row opens its game's details, and the page mounted again on the
// way back gives the focus to that row, not to the first.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import type { LibraryGame } from '@/emu'
import { i18n } from '@/i18n'
import { useNavHarness } from '@/design-system/components/navHarness'
import AllSavesPage from './AllSavesPage.vue'

const games = vi.hoisted(() =>
  ['Alpha', 'Beta'].map((title, i) => ({ id: `gba:0${i}`, title, console: 'gba', colour: '' })),
)
vi.mock('@/emu', () => ({
  emu: { settings: { schema: () => Promise.reject(new Error('no schema')) } },
}))
vi.mock('@/composables/useUiMode', () => ({ uiMode: { tv: false } }))
vi.mock('@/composables/useSettingsChanged', () => ({ useSettingsChanged: vi.fn() }))
vi.mock('@/composables/useToasts', () => ({ useErrorSink: () => vi.fn() }))
vi.mock('@/lib/library', () => ({ library: { games } }))
vi.mock('./useSavesSettings', () => ({
  useSavesSettings: () => ({ load: vi.fn(), slotCount: ref(4), autoq: ref('none') }),
}))
vi.mock('./useSaveShortcut', () => ({
  useSaveShortcut: () => ({ load: vi.fn(), combo: ref(null), key: ref(null) }),
}))
vi.mock('./useSavesOverview', () => ({
  useSavesOverview: () => ({
    loaded: ref(true),
    withSaves: computed(() => games as unknown as LibraryGame[]),
    load: vi.fn(),
    rowOf: () => '',
    isBroken: () => false,
  }),
}))

useNavHarness()

const show = async () => {
  const w = mount(AllSavesPage, { attachTo: document.body, global: { plugins: [i18n] } })
  await flushPromises()
  return w
}
const row = (title: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.includes(title))!

describe('AllSavesPage', () => {
  it('focuses, on the way back, the row of the game it opened', async () => {
    const first = await show()
    row('Beta').click()
    expect(first.emitted('openDetails')).toEqual([[games[1]]])
    first.unmount()
    const again = await show()
    expect(document.activeElement).toBe(row('Beta'))
    again.unmount()
  })
})
