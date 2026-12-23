// useGameOverrides' pointer row (UX item 48): DS and 3DS games, read on its own (a failure leaves
// the game's own values on screen), shown once (a game with its own value has it in its list).
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { i18n } from '@/i18n'
import type { GameOverride, LibraryGame, SettingEntry, SettingsSchema } from '@/emu'
import { useGameOverrides } from './useGameOverrides'

const bridge = vi.hoisted(() => ({
  gameOverrides: vi.fn(),
  page: vi.fn(),
  failWith: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: { settings: { gameOverrides: bridge.gameOverrides, page: bridge.page } },
}))
vi.mock('@/composables/useToasts', () => ({ useErrorSink: () => bridge.failWith }))
vi.mock('@/composables/useSettingsChanged', () => ({
  EVERY_SETTING: () => true,
  useSettingsChanged: () => {},
}))

const entry = (key: 'pad.pointer' | 'video.filter', options: string[]): SettingEntry => ({
  key,
  page: key.split('.')[0]!,
  kind: { type: 'choice', style: 'list', options, moreAtRuntime: false },
  default: options[0]!,
  levels: ['default', 'global', 'console', 'game'],
  perDevice: false,
  platform: 'all',
  phase: 0,
  hiddenOptions: [],
  synonyms: [],
  mostUsed: false,
  needsNativeVideo: false,
  wired: true,
  unsupportedConsoles: [],
  consoles: ['gb', 'gbc', 'gba', 'nds', '3ds'],
})
const schema: SettingsSchema = {
  device: 'desktop',
  currentPhase: 3,
  pages: [],
  groups: [],
  sections: [],
  entries: [
    entry('pad.pointer', ['mouse', 'right_stick']),
    entry('video.filter', ['smooth', 'sharp']),
  ],
}
vi.mock('@/lib/settingsModel', async importActual => ({
  ...(await importActual<typeof import('@/lib/settingsModel')>()),
  loadSchema: async () => schema,
}))

const override = (key: 'pad.pointer' | 'video.filter', value: string): GameOverride => ({
  key,
  page: key.split('.')[0]!,
  value,
  without: key === 'pad.pointer' ? 'mouse' : 'smooth',
  withoutLevel: 'default',
})

function overridesOf(console: LibraryGame['console']) {
  let api!: ReturnType<typeof useGameOverrides>
  mount(
    defineComponent({
      setup() {
        api = useGameOverrides(ref({ id: `${console}:1`, console } as LibraryGame))
        return () => null
      },
    }),
    { global: { plugins: [i18n] } },
  )
  return api
}

beforeEach(() => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'en'
  bridge.gameOverrides.mockResolvedValue([override('video.filter', 'sharp')])
  bridge.page.mockResolvedValue([{ key: 'pad.pointer', value: 'right_stick' }])
})

describe('useGameOverrides’ pointer row', () => {
  it('is there for a DS and a 3DS game with the value the game gets, not for a GBA one', async () => {
    for (const console of ['nds', '3ds'] as const) {
      const o = overridesOf(console)
      await flushPromises()
      expect(o.pointer.value).toEqual({
        name: 'Touching the bottom screen',
        value: 'Right stick as a pointer',
      })
    }
    const gba = overridesOf('gba')
    await flushPromises()
    expect(gba.pointer.value).toBeNull()
    expect(bridge.page).toHaveBeenCalledTimes(2)
  })

  it('a failed read leaves it out and says so; the game’s own values still show', async () => {
    const fail = { code: 'settingsUnreadable', params: {} }
    bridge.page.mockRejectedValue(fail)
    const o = overridesOf('nds')
    await flushPromises()
    expect(o.pointer.value).toBeNull()
    expect(o.loaded.value).toBe(true)
    expect(o.rows.value.map(r => r.key)).toEqual(['video.filter'])
    expect(bridge.failWith).toHaveBeenCalledExactlyOnceWith(fail)
  })

  it('a game with a value of its own has it once, in its own list', async () => {
    bridge.gameOverrides.mockResolvedValue([override('pad.pointer', 'right_stick')])
    const o = overridesOf('nds')
    await flushPromises()
    expect(o.rows.value.map(r => r.key)).toEqual(['pad.pointer'])
    expect(o.pointer.value).toBeNull()
  })
})
