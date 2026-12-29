// «Cartella dei salvataggi» (`saves.savedir`, #511): the row as the frames draw it (its name, no
// «Prossimamente»), the folder the saves are in as its sub, a press that opens its Dialog, and on
// the phone the row unavailable with its reason.
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { SettingEntry, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import SettingRow from './SettingRow.vue'

const bridge = vi.hoisted(() => ({
  location: vi.fn(() =>
    Promise.resolve({ folder: 'C:/data/saves', custom: false, unfinished: null, movable: true }),
  ),
}))
vi.mock('@/emu', () => ({
  emu: {
    settings: { onChanged: () => Promise.resolve(() => {}) },
    saves: {
      location: bridge.location,
      pickFolder: () => Promise.resolve(null),
      move: () => Promise.reject(new Error('not in this test')),
      onMoveProgress: () => Promise.resolve(() => {}),
    },
  },
}))

const SAVEDIR = {
  key: 'saves.savedir',
  page: 'saves',
  kind: { type: 'action', style: 'button' },
  default: null,
  levels: ['default', 'global'],
  perDevice: true,
  platform: 'desktop',
  phase: 0,
  hiddenOptions: [],
  unavailableOptions: [],
  synonyms: [],
  mostUsed: false,
  needsNativeVideo: false,
  wired: true,
  unsupportedConsoles: [],
  consoles: ['gb', 'gbc', 'gba', 'nds', '3ds'],
} as unknown as SettingEntry

async function row(device: 'desktop' | 'phone') {
  i18n.global.locale.value = 'en'
  const schema = { device, currentPhase: 3, entries: [SAVEDIR] } as unknown as SettingsSchema
  const w = mount(
    defineComponent(() => {
      provideToasts(createToasts())
      return () =>
        h(SettingRow, {
          entry: SAVEDIR,
          row: undefined,
          schema,
          level: 'global',
          levelName: () => 'All games',
          scoped: false,
          console: null,
        })
    }),
    {
      attachTo: document.body,
      global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
    },
  )
  await flushPromises()
  return w
}

afterEach(() => {
  bridge.location.mockClear()
  document.body.innerHTML = ''
})

describe('«Cartella dei salvataggi»', () => {
  it('names the folder the saves are in, with no «Prossimamente»', async () => {
    const w = await row('desktop')
    const item = w.find('[data-setting-key="saves.savedir"]')
    expect(item.text()).toContain(i18n.global.t('settings.saves.savedir.name'))
    expect(item.find('[data-slot="ed-item__sub"]').text()).toBe(
      i18n.global.t('savesFolder.default'),
    )
    expect(w.text()).not.toContain(i18n.global.t('ds.bind.soon'))
    w.unmount()
  })

  it('a folder the user chose is its sub', async () => {
    bridge.location.mockResolvedValueOnce({
      folder: 'D:/Saves',
      custom: true,
      unfinished: null,
      movable: true,
    })
    const w = await row('desktop')
    expect(w.find('[data-slot="ed-item__sub"]').text()).toBe('D:/Saves')
    w.unmount()
  })

  it('a press opens its Dialog, on where the saves are', async () => {
    const w = await row('desktop')
    await w.find('[data-setting-key="saves.savedir"]').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain(i18n.global.t('savesFolder.where'))
    expect(document.body.textContent).toContain(i18n.global.t('savesFolder.choose'))
    w.unmount()
  })

  it('on the phone it cannot be used and says why, without asking where the saves are', async () => {
    const w = await row('phone')
    const item = w.find('[data-setting-key="saves.savedir"]')
    expect(item.attributes('aria-disabled')).toBe('true')
    expect(item.find('[data-slot="ed-item__sub"]').text()).toBe(
      i18n.global.t('settingsUi.lockedDesktop'),
    )
    expect(bridge.location).not.toHaveBeenCalled()
    await item.trigger('click')
    await flushPromises()
    expect(document.body.textContent).not.toContain(i18n.global.t('savesFolder.where'))
    w.unmount()
  })
})
