// An action still to come keeps its faded button with the reason and its «Prossimamente» Badge
// («Importa le impostazioni»).
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { SettingEntry, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import SettingRow from './SettingRow.vue'

vi.mock('@/emu', () => ({ emu: { settings: { onChanged: () => Promise.resolve(() => {}) } } }))

const action = (key: string, page: string) =>
  ({
    key,
    page,
    kind: { type: 'action', style: 'button' },
    default: null,
    levels: ['default', 'global'],
    perDevice: false,
    platform: 'all',
    phase: 0,
    hiddenOptions: [],
    unavailableOptions: [],
    synonyms: [],
    mostUsed: false,
    needsNativeVideo: false,
    wired: false,
    unsupportedConsoles: [],
    consoles: ['gb', 'gbc', 'gba', 'nds', '3ds'],
  }) as unknown as SettingEntry

async function row(entry: SettingEntry) {
  i18n.global.locale.value = 'en'
  const schema = {
    device: 'desktop',
    currentPhase: 3,
    entries: [entry],
  } as unknown as SettingsSchema
  const w = mount(
    defineComponent(() => {
      provideToasts(createToasts())
      return () =>
        h(SettingRow, {
          entry,
          row: undefined,
          schema,
          level: 'global',
          levelName: () => 'All games',
          scoped: false,
          console: null,
        })
    }),
    { global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } } },
  )
  await flushPromises()
  return w
}

describe('an action row still to come', () => {
  it('keeps its button, unavailable, and its Badge', async () => {
    const w = await row(action('presets.importset', 'presets'))
    expect(w.find('[data-slot="ed-badge"]').exists()).toBe(true)
    expect(w.find('button').attributes('aria-disabled')).toBe('true')
  })
})
