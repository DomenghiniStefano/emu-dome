// «Cartella dei salvataggi» (`saves.savedir`, #511): the row as the frames draw it (its name, no
// «Prossimamente»), the folder the saves are in as its sub, a press that opens its Dialog, what a
// refused or failed move leads to, and on the phone the row unavailable with its reason.
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { SavesLocation, SettingEntry, SettingsSchema } from '@/emu'
import { i18n } from '@/i18n'
import { errorText } from '@/i18n/labels'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import SettingRow from './SettingRow.vue'

const bridge = vi.hoisted(() => {
  const home = 'C:/data/saves'
  const at = (folder: string, custom: boolean): SavesLocation => ({
    folder,
    custom,
    unfinished: null,
    movable: true,
    problem: null,
  })
  return {
    location: vi.fn((): Promise<SavesLocation> => Promise.resolve(at(home, false))),
    pickFolder: vi.fn((): Promise<string | null> => Promise.resolve(null)),
    relocate: vi.fn((to: string | null) => Promise.resolve(at(to ?? home, to !== null))),
    move: vi.fn(() => Promise.reject(new Error('not in this test'))),
  }
})
vi.mock('@/emu', () => ({
  emu: {
    settings: { onChanged: () => Promise.resolve(() => {}) },
    saves: {
      location: bridge.location,
      pickFolder: bridge.pickFolder,
      move: bridge.move,
      relocate: bridge.relocate,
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
  bridge.pickFolder.mockClear()
  bridge.relocate.mockClear()
  bridge.move.mockClear()
  document.body.innerHTML = ''
})

/** The Dialog's button named `name` (it opens in a portal on the body). */
function button(name: string): HTMLElement {
  const all = Array.from(document.body.querySelectorAll<HTMLElement>('button'))
  const found = all.find(b => b.textContent?.trim() === name)
  if (!found) throw new Error(`no button «${name}»`)
  return found
}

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
      problem: null,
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

  it('when the folder is gone it asks where the saves are, and nothing is copied', async () => {
    const gone = {
      folder: 'E:/Saves',
      custom: true,
      unfinished: null,
      movable: true,
      problem: { code: 'savesFolderMissing', params: { folder: 'E:/Saves' } },
    } as SavesLocation
    bridge.location.mockResolvedValueOnce(gone).mockResolvedValueOnce(gone)
    bridge.pickFolder.mockResolvedValueOnce('F:/Saves')
    const body = () => document.body.textContent ?? ''
    const w = await row('desktop')
    await w.find('[data-setting-key="saves.savedir"]').trigger('click')
    await flushPromises()
    expect(body()).toContain(errorText(gone.problem))
    expect(body()).not.toContain(i18n.global.t('savesFolder.where'))
    expect(body()).toContain(i18n.global.t('savesFolder.findHome'))

    button(i18n.global.t('savesFolder.find')).click()
    await flushPromises()
    expect(body()).toContain(i18n.global.t('savesFolder.findTitle'))
    button(i18n.global.t('savesFolder.use')).click()
    await flushPromises()

    expect(bridge.relocate).toHaveBeenCalledWith('F:/Saves')
    expect(bridge.move).not.toHaveBeenCalled()
    expect(body()).not.toContain(i18n.global.t('savesFolder.findTitle'))
    expect(w.find('[data-slot="ed-item__sub"]').text()).toBe('F:/Saves')
    w.unmount()
  })

  it('a folder that holds EmuDome saves of its own offers to use them, nothing copied', async () => {
    bridge.pickFolder.mockResolvedValueOnce('F:/Saves')
    bridge.move.mockRejectedValueOnce({ code: 'savesMoveFolderNotEmpty', params: {} })
    const body = () => document.body.textContent ?? ''
    const w = await row('desktop')
    await w.find('[data-setting-key="saves.savedir"]').trigger('click')
    await flushPromises()
    button(i18n.global.t('savesFolder.choose')).click()
    await flushPromises()
    button(i18n.global.t('savesFolder.move')).click()
    await flushPromises()

    expect(body()).toContain(i18n.global.t('savesFolder.adoptTitle'))
    button(i18n.global.t('savesFolder.adopt')).click()
    await flushPromises()

    expect(bridge.move).toHaveBeenCalledTimes(1)
    expect(bridge.relocate).toHaveBeenCalledWith('F:/Saves')
    expect(body()).not.toContain(i18n.global.t('savesFolder.adoptTitle'))
    expect(w.find('[data-slot="ed-item__sub"]').text()).toBe('F:/Saves')
    w.unmount()
  })

  it('a move that failed goes back to the first step, its reason in the note', async () => {
    const failed = { code: 'savesMoveFailed', params: { cause: 'notFound' } }
    bridge.pickFolder.mockResolvedValueOnce('F:/Saves')
    bridge.move.mockRejectedValueOnce(failed)
    const body = () => document.body.textContent ?? ''
    const w = await row('desktop')
    await w.find('[data-setting-key="saves.savedir"]').trigger('click')
    await flushPromises()
    button(i18n.global.t('savesFolder.choose')).click()
    await flushPromises()
    button(i18n.global.t('savesFolder.move')).click()
    await flushPromises()

    expect(body()).toContain(errorText(failed))
    expect(body()).toContain(i18n.global.t('savesFolder.choose'))
    expect(body()).not.toContain(i18n.global.t('savesFolder.confirmTitle'))
    expect(body()).not.toContain(i18n.global.t('savesFolder.use'))
    expect(bridge.relocate).not.toHaveBeenCalled()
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
