import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { useRescan } from '@/composables/useRescan'
import { createToasts, provideToasts, type Toasts } from '@/composables/useToasts'
import type { LibraryFolder, LibraryGame } from '@/emu'
import { i18n } from '@/i18n'
import { library } from '@/lib/library'
import { streamerMode } from '@/lib/streamerMode'
import { nextMillisecond, track, useNavHarness } from '@/design-system/components/navHarness'
import FoldersPage from './FoldersPage.vue'
import { folderRows } from './folders'

const bridge = vi.hoisted(() => ({
  removeFolder: vi.fn<(path: string, keep?: boolean) => Promise<void>>(),
  restoreFolder: vi.fn<(path: string) => Promise<void>>(),
  releaseFolder: vi.fn<(path: string) => Promise<void>>(),
  openFolder: vi.fn<(path: string) => Promise<void>>(),
  chooseFolder: vi.fn<() => Promise<string | null>>(),
  scan: vi.fn<() => Promise<void>>(),
}))
vi.mock('@/emu', () => ({
  emu: {
    settings: {
      onChanged: () => Promise.resolve(() => {}),
      schema: () => Promise.resolve({ device: 'desktop' }),
    },
    library: bridge,
  },
}))

useNavHarness()

const folder = (path: string, access: LibraryFolder['access'] = 'reachable'): LibraryFolder => ({
  path,
  name: path,
  title: path.split('/').at(-1) ?? path,
  picked: false,
  access,
})
const t = i18n.global.t
const unlinkOf = (name: string) =>
  document.querySelector<HTMLElement>(
    `[aria-label="${t('library.folders.unlinkName', { name })}"]`,
  ) ?? undefined
const byText = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('button')].find(b => b.textContent?.trim() === text)
const addButton = () => byText(t('library.addGamesMenu'))
async function press(el: HTMLElement | undefined) {
  el?.focus()
  nextMillisecond()
  el?.click()
  await flushPromises()
}

let toasts: Toasts
async function show() {
  toasts = createToasts()
  track(
    mount(
      defineComponent(() => {
        provideToasts(toasts)
        return () => h(FoldersPage)
      }),
      { attachTo: document.body, global: { plugins: [i18n] } },
    ),
  )
  await flushPromises()
}

beforeEach(() => {
  i18n.global.locale.value = 'en'
  library.folders = [folder('D:/A'), folder('D:/B'), folder('D:/C')]
  library.games = []
  library.scanning = false
  library.lastScan = null
  streamerMode.value = false
  bridge.removeFolder.mockReset().mockImplementation(async path => {
    library.folders = library.folders.filter(f => f.path !== path)
  })
  bridge.restoreFolder.mockReset().mockResolvedValue(undefined)
  bridge.releaseFolder.mockReset().mockResolvedValue(undefined)
  bridge.openFolder.mockReset().mockResolvedValue(undefined)
  bridge.chooseFolder.mockReset().mockResolvedValue(null)
  bridge.scan.mockReset().mockResolvedValue(undefined)
})

describe('folderRows (#471)', () => {
  it('names a folder by its own name from Rust, a path only for one on disk', () => {
    const tree = 'content://x/tree/primary%3AGames'
    const rows = folderRows(
      ['E:\\ROM\\GBA', tree, 'F:\\3DS'],
      [
        {
          path: 'E:\\ROM\\GBA',
          name: 'E:\\ROM\\GBA',
          title: 'GBA',
          picked: false,
          access: 'reachable',
        },
        { path: tree, name: 'Games', title: 'Games', picked: true, access: 'reachable' },
        { path: 'F:\\3DS', name: 'F:\\3DS', title: '3DS', picked: false, access: 'unreachable' },
      ],
      [{ folder: 'E:\\ROM\\GBA' }, { folder: 'E:\\ROM\\GBA' }] as LibraryGame[],
      true,
      'Chosen folder',
    )
    expect(rows).toEqual([
      {
        path: 'E:\\ROM\\GBA',
        name: 'GBA',
        shownPath: 'E:\\ROM\\GBA',
        games: 2,
        state: 'searching',
      },
      { path: tree, name: 'Games', shownPath: null, games: 0, state: 'searching' },
      { path: 'F:\\3DS', name: '3DS', shownPath: 'F:\\3DS', games: 0, state: 'unreachable' },
    ])
    // Not listed by the library yet: no name, no path.
    expect(folderRows(['D:/X'], [], [], false, 'Chosen folder')[0]).toMatchObject({
      name: 'Chosen folder',
      shownPath: null,
    })
  })
})

describe('FoldersPage (#471)', () => {
  it('«Scollega»: the focus goes to the next row’s, else the previous one’s, else the add button', async () => {
    await show()
    await press(unlinkOf('B'))
    expect(bridge.removeFolder).toHaveBeenLastCalledWith('D:/B', true)
    expect(document.activeElement).toBe(unlinkOf('C'))
    await press(unlinkOf('C'))
    expect(document.activeElement).toBe(unlinkOf('A'))
    await press(unlinkOf('A'))
    expect(document.activeElement).toBe(addButton())
    expect(document.body.textContent).toContain(t('settings.library.folders.value.none'))
  })

  it('«Scollega» says «Cartella scollegata» with «Annulla», which adds the folder back; its end releases it', async () => {
    await show()
    await press(unlinkOf('B'))
    const toast = toasts.list.value.at(-1)
    expect(toast?.text).toBe(t('library.folders.unlinked'))
    expect(toast?.action?.label).toBe(t('library.folders.undo'))
    let answer = () => {}
    bridge.restoreFolder.mockReturnValue(new Promise<void>(ok => (answer = ok)))
    toast?.action?.run()
    expect(bridge.restoreFolder).toHaveBeenCalledExactlyOnceWith('D:/B')
    toast?.gone?.()
    // The release waits for «Annulla»'s answer.
    await flushPromises()
    expect(bridge.releaseFolder).not.toHaveBeenCalled()
    answer()
    await flushPromises()
    expect(bridge.releaseFolder).toHaveBeenCalledExactlyOnceWith('D:/B')
  })

  it('a removal refused keeps the folder, says why, and the button works again', async () => {
    bridge.removeFolder.mockRejectedValue({ code: 'settingUnknown', params: { key: 'x' } })
    await show()
    await press(unlinkOf('A'))
    expect(document.activeElement).toBe(unlinkOf('A'))
    expect(toasts.list.value.at(-1)?.kind).toBe('error')
    await press(unlinkOf('A'))
    expect(bridge.removeFolder).toHaveBeenCalledTimes(2)
  })

  it('a folder that cannot be read: its reason and «Scegli di nuovo…», no «Apri»', async () => {
    library.folders = [folder('D:/A'), folder('D:/B', 'unreachable')]
    await show()
    expect(document.body.textContent).toContain(t('settings.library.folders.value.unreachable'))
    expect(
      document.querySelector(
        `[aria-label="${t('library.folders.chooseAgainName', { name: 'B' })}"]`,
      ),
    ).not.toBeNull()
    expect(
      document.querySelector(`[aria-label="${t('library.folders.openName', { name: 'B' })}"]`),
    ).toBeNull()
    await press(
      document.querySelector<HTMLElement>(
        `[aria-label="${t('library.folders.openName', { name: 'A' })}"]`,
      ) ?? undefined,
    )
    expect(bridge.openFolder).toHaveBeenCalledExactlyOnceWith('D:/A')
  })

  it('«Cerca di nuovo i giochi» turns at once and says the scan’s own count of new games', async () => {
    library.games = [{ folder: 'D:/A' }] as LibraryGame[]
    await show()
    const button = byText(t('library.folders.rescan'))
    await press(button)
    expect(bridge.scan).toHaveBeenCalledTimes(1)
    expect(button?.getAttribute('aria-busy')).toBe('true')
    // An older scan ending now is not this one: nothing said, still busy.
    library.lastScan = { run: library.scans, added: 5 }
    await flushPromises()
    expect(toasts.list.value).toHaveLength(0)
    expect(button?.getAttribute('aria-busy')).toBe('true')
    // Its scan: one game in, another gone (the list is as long as before), and says 1.
    library.scans++
    library.scanning = true
    await flushPromises()
    library.games = [{ folder: 'D:/B' }] as LibraryGame[]
    library.scanning = false
    library.lastScan = { run: library.scans, added: 1 }
    await flushPromises()
    expect(toasts.list.value.map(x => x.text)).toEqual([t('library.folders.found', { n: 1 }, 1)])
    expect(button?.getAttribute('aria-busy')).toBeNull()
  })

  it('«Cerca di nuovo i giochi» from the library’s menu says nothing: L11’s Banner does', async () => {
    toasts = createToasts()
    let rescan = async () => {}
    // As AddGamesMenu calls it: no `say`.
    const menu = defineComponent(() => {
      rescan = useRescan().rescan
      return () => h('div')
    })
    track(
      mount(
        defineComponent(() => {
          provideToasts(toasts)
          return () => h(menu)
        }),
        { attachTo: document.body, global: { plugins: [i18n] } },
      ),
    )
    await rescan()
    library.scans++
    library.lastScan = { run: library.scans, added: 2 }
    await flushPromises()
    expect(toasts.list.value).toHaveLength(0)
  })

  it('in streamer mode no path is shown, named or in a label', async () => {
    streamerMode.value = true
    library.folders = [folder('D:/Private/Roms'), folder('D:/Private/Old', 'unreachable')]
    await show()
    expect(document.body.innerHTML).not.toContain('Private')
    expect(document.body.textContent).toContain(t('library.folderUnnamed'))
  })
})
