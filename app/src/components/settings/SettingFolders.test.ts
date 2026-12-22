import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { createToasts, provideToasts } from '@/composables/useToasts'
import type { LibraryFolder, LibraryGame } from '@/emu'
import { i18n } from '@/i18n'
import { library } from '@/lib/library'
import { streamerMode } from '@/lib/streamerMode'
import { nextMillisecond, track, useNavHarness } from '@/design-system/components/navHarness'
import SettingFolders from './SettingFolders.vue'

const bridge = vi.hoisted(() => ({
  removeFolder: vi.fn<(path: string) => Promise<void>>(),
  chooseFolder: vi.fn<() => Promise<string | null>>(),
}))
vi.mock('@/emu', () => ({
  emu: { settings: { onChanged: () => Promise.resolve(() => {}) }, library: bridge },
}))

useNavHarness()

const folder = (path: string, access: LibraryFolder['access'] = 'reachable') => ({
  path,
  name: path,
  access,
})
const xOf = (path: string) =>
  document.querySelector<HTMLElement>(`[aria-label="Remove: ${path}"]`) ?? undefined
const addButton = () =>
  [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.trim() === 'Add…')
const subs = () =>
  [...document.querySelectorAll('[data-slot="ed-item__sub"]')].map(s => s.textContent)
async function press(el: HTMLElement | undefined) {
  el?.focus()
  nextMillisecond()
  el?.click()
  await flushPromises()
}

/** The row's folders: `folders` is the setting, as the backend's event changes it. */
const folders = ref<string[]>([])
async function show(paths: string[]) {
  folders.value = paths
  track(
    mount(
      defineComponent(() => {
        provideToasts(createToasts())
        return () => h(SettingFolders, { folders: folders.value, addText: 'Add…', disabled: false })
      }),
      { attachTo: document.body, global: { plugins: [i18n] } },
    ),
  )
  await flushPromises()
}

beforeEach(() => {
  i18n.global.locale.value = 'en'
  library.folders = [folder('A'), folder('B'), folder('C')]
  library.games = []
  library.scanning = false
  streamerMode.value = false
  bridge.removeFolder.mockReset().mockImplementation(async path => {
    folders.value = folders.value.filter(f => f !== path)
  })
  bridge.chooseFolder.mockReset().mockResolvedValue(null)
})

describe('SettingFolders', () => {
  it('a folder removed: the focus goes to the next X, else the previous one, else the add button', async () => {
    await show(['A', 'B', 'C'])
    await press(xOf('B'))
    expect(bridge.removeFolder).toHaveBeenLastCalledWith('B')
    expect(document.activeElement).toBe(xOf('C'))
    await press(xOf('C'))
    expect(document.activeElement).toBe(xOf('A'))
    await press(xOf('A'))
    expect(document.activeElement).toBe(addButton())
    expect(document.body.textContent).toContain(
      i18n.global.t('settings.library.folders.value.none'),
    )
  })

  it('a removal refused keeps the folder and the focus on its X', async () => {
    bridge.removeFolder.mockRejectedValue({ code: 'settingUnknown', params: { key: 'x' } })
    await show(['A', 'B'])
    await press(xOf('A'))
    expect(document.activeElement).toBe(xOf('A'))
    // The X works again.
    await press(xOf('A'))
    expect(bridge.removeFolder).toHaveBeenCalledTimes(2)
  })

  it('the list changes after the command resolves, another folder gone meanwhile: the focus still follows', async () => {
    bridge.removeFolder.mockResolvedValue(undefined)
    await show(['A', 'B', 'C'])
    await press(xOf('B'))
    // Another change first: B is still there, its X keeps the focus.
    folders.value = ['A', 'B', 'C', 'D']
    await flushPromises()
    expect(document.activeElement).toBe(xOf('B'))
    folders.value = ['A', 'C', 'D']
    await flushPromises()
    expect(document.activeElement).toBe(xOf('C'))
  })

  it('the command fails but the folder goes: the focus follows', async () => {
    bridge.removeFolder.mockRejectedValue({
      code: 'libraryWriteFailed',
      params: { cause: 'other' },
    })
    await show(['A', 'B'])
    await press(xOf('A'))
    expect(document.activeElement).toBe(xOf('A'))
    folders.value = ['B']
    await flushPromises()
    expect(document.activeElement).toBe(xOf('B'))
  })

  it('the focus moved elsewhere before the folder goes stays there', async () => {
    bridge.removeFolder.mockResolvedValue(undefined)
    await show(['A', 'B'])
    await press(xOf('A'))
    addButton()?.focus()
    folders.value = ['B']
    await flushPromises()
    expect(document.activeElement).toBe(addButton())
  })

  it('while the library scans, a folder with no games yet says so, not «0 games»', async () => {
    library.scanning = true
    library.games = [{ folder: 'A' }] as LibraryGame[]
    await show(['A', 'B'])
    expect(subs()).toEqual([
      i18n.global.t('firstRun.games.count', { n: 1 }, 1),
      i18n.global.t('library.scan.title'),
    ])
    library.scanning = false
    await flushPromises()
    expect(subs()[1]).toBe(i18n.global.t('firstRun.games.count', { n: 0 }, 0))
  })

  it('in streamer mode no path is shown, named or in a tooltip', async () => {
    streamerMode.value = true
    library.folders = [folder('D:/Private/Roms'), folder('D:/Private/Old', 'unreachable')]
    await show(['D:/Private/Roms', 'D:/Private/Old'])
    expect(document.querySelectorAll('[data-slot="ed-item"]')).toHaveLength(2)
    // The whole markup: the titles, the subs, every `aria-label` and `title`.
    expect(document.body.innerHTML).not.toContain('Private')
    expect(document.body.textContent).toContain(i18n.global.t('library.folderUnnamed'))
  })

  it('one removal and one picker at a time', async () => {
    bridge.removeFolder.mockReturnValue(new Promise(() => {}))
    bridge.chooseFolder.mockReturnValue(new Promise(() => {}))
    await show(['A', 'B'])
    await press(xOf('A'))
    await press(xOf('B'))
    expect(bridge.removeFolder).toHaveBeenCalledTimes(1)
    await press(addButton())
    await press(addButton())
    expect(bridge.chooseFolder).toHaveBeenCalledTimes(1)
  })

  it('a folder that cannot be read says why instead of its games', async () => {
    library.folders = [folder('A'), folder('B', 'unreachable')]
    await show(['A', 'B'])
    expect(subs()).toEqual([
      i18n.global.t('firstRun.games.count', { n: 0 }, 0),
      i18n.global.t('settings.library.folders.value.unreachable'),
    ])
  })
})
