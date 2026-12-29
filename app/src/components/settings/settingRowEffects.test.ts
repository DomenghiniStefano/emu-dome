// «Effetto schermo» on the Compatible method (a11-204): the row says why, with the way to Video,
// and each card what it needs.
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { SettingEntry, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { nativeAvailable, videoMode } from '@/lib/videoMode'
import SettingRow from './SettingRow.vue'

vi.mock('@/emu', () => ({ emu: { settings: { onChanged: () => Promise.resolve(() => {}) } } }))

const entry = {
  key: 'fx.fxpick',
  page: 'screens',
  kind: { type: 'choice', style: 'cards', options: ['none', 'lcd'] },
  default: 'none',
  levels: ['default', 'global'],
  perDevice: false,
  platform: 'all',
  phase: 0,
  hiddenOptions: [],
  unavailableOptions: [],
  synonyms: [],
  mostUsed: false,
  needsNativeVideo: true,
  wired: true,
  unsupportedConsoles: [],
  consoles: ['gba'],
} as unknown as SettingEntry

afterEach(() => {
  videoMode.value = 'native'
  nativeAvailable.value = false
  document.body.innerHTML = ''
})

describe('the screen effects on Compatible', () => {
  it('says why on the row and the cards, and leads to Video', async () => {
    i18n.global.locale.value = 'en'
    videoMode.value = 'webview'
    nativeAvailable.value = true
    const open = vi.fn()
    const w = mount(
      defineComponent(() => {
        provideToasts(createToasts())
        return () =>
          h(SettingRow, {
            entry,
            row: undefined,
            schema: { device: 'desktop', currentPhase: 3, entries: [entry] } as SettingsSchema,
            level: 'global',
            levelName: () => 'All games',
            scoped: false,
            onOpenVideo: open,
          })
      }),
      {
        attachTo: document.body,
        global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
      },
    )
    await flushPromises()
    expect(w.text()).toContain(i18n.global.t('settingsUi.effectsOff.desktop'))
    const needs = i18n.global.t('settingsUi.needsNativeCard')
    expect(w.findAll('[data-slot="ed-card__why"]').map(c => c.text())).toEqual([needs, needs])
    await w.get('[data-slot="ed-link"]').trigger('click')
    expect(open).toHaveBeenCalledOnce()
    w.unmount()
  })
})
