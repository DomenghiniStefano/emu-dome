// «Effetto schermo» on the Compatible method (a11-204): the row says why, with the way to Video,
// and each card what it needs.
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, type VNode } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { SettingEntry, SettingRecent, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import { nativeAvailable, videoMode } from '@/lib/videoMode'
import SettingRow from './SettingRow.vue'
import SettingsOverview from './SettingsOverview.vue'
import { settle } from '@/design-system/components/navHarness'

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

const schema = { device: 'desktop', currentPhase: 3, entries: [entry] } as SettingsSchema

async function compatible(render: () => VNode) {
  i18n.global.locale.value = 'en'
  videoMode.value = 'webview'
  nativeAvailable.value = true
  const w = mount(
    defineComponent(() => {
      provideToasts(createToasts())
      return render
    }),
    {
      attachTo: document.body,
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    },
  )
  await settle()
  return w
}
const row = (more: Record<string, unknown>) =>
  h(SettingRow, {
    entry,
    row: undefined,
    schema,
    level: 'global',
    levelName: () => 'All games',
    scoped: false,
    ...more,
  })

describe('the screen effects on Compatible', () => {
  it('says why on the row and the cards, and leads to Video', async () => {
    const open = vi.fn()
    const w = await compatible(() => row({ videoLink: true, onOpenVideo: open }))
    expect(w.text()).toContain(i18n.global.t('settingsUi.effectsOff.desktop'))
    const needs = i18n.global.t('settingsUi.needsNativeCard')
    expect(w.findAll('[data-slot="ed-card__why"]').map(c => c.text())).toEqual([needs, needs])
    await w.get('[data-slot="ed-link"]').trigger('click')
    expect(open).toHaveBeenCalledOnce()
    w.unmount()
  })

  it('keeps the lock line and draws no link where nothing opens Video (the quick menu)', async () => {
    const w = await compatible(() => row({}))
    expect(w.find('[data-slot="ed-link"]').exists()).toBe(false)
    expect(w.text()).toContain(i18n.global.t('settingsUi.lockedNeedsNative'))
    w.unmount()
  })

  it('leads to Video from «Modificate di recente» too', async () => {
    const open = vi.fn()
    const w = await compatible(() =>
      h(SettingsOverview, {
        schema,
        values: {},
        recent: [{ key: 'fx.fxpick', level: 'global', at: 0 } as SettingRecent],
        levelName: () => 'All games',
        onOpenVideo: open,
      }),
    )
    await w.get('[data-slot="ed-link"]').trigger('click')
    expect(open).toHaveBeenCalledOnce()
    w.unmount()
  })
})
