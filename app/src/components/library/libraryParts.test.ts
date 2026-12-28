import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, reactive, ref, type Ref } from 'vue'
import { i18n } from '@/i18n'
import { dispatchNav, focusInitial, useNavScope } from '@/nav'
import { nextMillisecond, track, useNavHarness } from '@/design-system/components/navHarness'
import type { LibraryGame } from '@/emu'
import type { MessageKey } from '@/i18n/typed'
import { library } from '@/lib/library'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { provideShellJump } from '@/components/shell/useShellJump'
import { closedFolders } from './closedBanners'
import GameUnavailableDialog from './GameUnavailableDialog.vue'
import type { ShowKey } from './librarySort'
import LibraryBanners from './LibraryBanners.vue'
import LibrarySortButton from './LibrarySortButton.vue'
import LibraryToolbar from './LibraryToolbar.vue'
import type { UnreachableFolder } from './libraryView'

vi.mock('@/emu', () => ({ emu: {}, AUTO_SLOT: 0, isAutoSlot: (s: number) => s === 0 }))
const adding = vi.hoisted(() => ({ busy: null as Ref<unknown> | null }))
vi.mock('@/composables/useAddGames', async () => {
  const { ref } = await import('vue')
  const busy = ref(null)
  adding.busy = busy
  return { useAddGames: () => ({ busy, addFiles: () => {}, replaceFolder: () => {} }) }
})

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
const chips = () => [...document.querySelectorAll<HTMLElement>('[data-slot="ed-chip"]')]
const chip = (label: string) => chips().find(c => c.textContent?.startsWith(label))

/** «I tuoi giochi» as LibraryView lays it out: «Ordina e filtra» in the head, the chips under it,
 * the «Mostra» switches held by the test. */
async function toolbar(on: ShowKey[], { initial = false, consoles = true } = {}) {
  i18n.global.locale.value = 'en'
  const show = reactive({ favourites: false, unplayed: false, here: false, hidden: false })
  on.forEach(k => (show[k] = true))
  const Host = defineComponent(() => {
    const root = ref<HTMLElement | null>(null)
    useNavScope(root)
    return () =>
      h('div', { ref: root }, [
        h(
          LabelledBlock,
          { title: 'Your games' },
          {
            actions: () =>
              h(LibrarySortButton, { sort: 'last_played', show, phone: false, view: 'grid' }),
            default: () =>
              h(LibraryToolbar, {
                chips: consoles ? [{ id: 'gba', count: 3 }] : [],
                consoles: [],
                show,
                phone: false,
                initial,
                onToggle: (k: ShowKey) => (show[k] = !show[k]),
              }),
          },
        ),
      ])
  })
  const w = track(mount(Host, { global: { plugins: [i18n] }, attachTo: document.body }))
  await settle()
  nextMillisecond()
  return w.element as HTMLElement
}
/** A on the focused chip, then the toolbar's answer. */
async function confirm() {
  dispatchNav('confirm')
  await settle()
  nextMillisecond()
}

describe('LibraryToolbar', () => {
  it('a «Show» chip turned off hands the focus to the chip after it, else the one before (#132)', async () => {
    await toolbar(['favourites', 'unplayed'])
    chip(i18n.global.t('library.show.favourites'))!.focus()
    await confirm()
    expect(document.activeElement).toBe(chip(i18n.global.t('library.show.unplayed')))
    // The last «Show» chip: the console chip after it.
    await confirm()
    expect(document.activeElement).toBe(chip(i18n.global.t('console.gba')))
  })

  it('with no chip after it, the one before; with none left, the order’s button', async () => {
    await toolbar(['favourites', 'unplayed'], { consoles: false })
    chip(i18n.global.t('library.show.unplayed'))!.focus()
    await confirm()
    expect(document.activeElement).toBe(chip(i18n.global.t('library.show.favourites')))
    await confirm()
    expect(document.activeElement?.textContent?.trim()).toBe(
      i18n.global.t('library.sortButton.last_played'),
    )
  })

  it('marks its first chip as the page’s first focus when asked (no «Continue playing»)', async () => {
    const root = await toolbar(['unplayed'], { initial: true })
    focusInitial(root)
    expect(document.activeElement).toBe(chip(i18n.global.t('library.show.unplayed')))
  })
})

describe('LibraryBanners', () => {
  const folder = (access: UnreachableFolder['access']): UnreachableFolder => ({
    path: `C:/${access}`,
    name: access,
    count: 2,
    access,
  })
  const mountBanners = (folders: UnreachableFolder[], phone = false) => {
    i18n.global.locale.value = 'en'
    return track(
      mount(LibraryBanners, {
        props: { folders, phone },
        global: { plugins: [i18n] },
        attachTo: document.body,
      }),
    )
  }
  const hint = () => i18n.global.t('library.unreachable.hint')

  it('asks to reconnect the drive for a folder that may be on one (#138)', async () => {
    const w = mountBanners([folder('unreachable')])
    await settle()
    expect(w.text()).toContain(hint())
  })

  it('on the phone, asks to put the SD card back and open EmuDome again', async () => {
    const w = mountBanners([folder('unreachable')], true)
    await settle()
    expect(w.text()).toContain(i18n.global.t('library.unreachable.hintPhone'))
    expect(w.text()).not.toContain(hint())
  })

  it('«Gestisci cartelle» opens the page of the folders (#471)', async () => {
    i18n.global.locale.value = 'en'
    const jump = vi.fn()
    const w = track(
      mount(
        defineComponent(() => {
          provideShellJump(jump)
          return () => h(LibraryBanners, { folders: [folder('unreachable')], phone: false })
        }),
        { global: { plugins: [i18n] }, attachTo: document.body },
      ),
    )
    await settle()
    const button = w
      .findAll('button')
      .find(b => b.text() === i18n.global.t('library.folders.manage'))
    await button?.trigger('click')
    expect(jump).toHaveBeenCalledExactlyOnceWith('manageFolders')
  })

  it('not for a folder whose permission was taken back', async () => {
    const w = mountBanners([folder('permissionLost')])
    await settle()
    expect(w.text()).not.toContain(hint())
  })

  it('a folder’s × closes it for the run; the focus goes to the next Banner', async () => {
    try {
      const folders = [folder('unreachable'), folder('blocked')]
      const w = mountBanners(folders)
      await settle()
      const banner = (key: string) => document.querySelector(`[data-banner-key="${key}"]`)
      const close = banner('C:/unreachable')!.querySelector<HTMLElement>(
        '[data-slot="ed-banner__close"]',
      )!
      close.focus()
      close.click()
      await settle()
      expect(banner('C:/unreachable')).toBeNull()
      expect(banner('C:/blocked')!.contains(document.activeElement)).toBe(true)
      // Back to the Library: still closed.
      w.unmount()
      mountBanners(folders)
      await settle()
      expect(banner('C:/unreachable')).toBeNull()
      expect(banner('C:/blocked')).not.toBeNull()
    } finally {
      closedFolders.clear()
    }
  })

  it('a closed folder’s Banner comes back for another problem of the same folder', async () => {
    try {
      // Its own path: a Banner of `C:/unreachable` from the test before can still be in the page
      // (seen failing once when run after it).
      const gone = { ...folder('unreachable'), path: 'D:/Games' }
      const w = mountBanners([gone])
      await settle()
      const banner = () => document.querySelector(`[data-banner-key="${gone.path}"]`)
      banner()!.querySelector<HTMLElement>('[data-slot="ed-banner__close"]')!.click()
      await settle()
      expect(banner()).toBeNull()
      await w.setProps({ folders: [{ ...gone, access: 'permissionLost' }] })
      await settle()
      expect(banner()).not.toBeNull()
    } finally {
      closedFolders.clear()
    }
  })
})

describe('GameUnavailableDialog', () => {
  it('the action whose picker is open turns; the other waits, unavailable', async () => {
    i18n.global.locale.value = 'en'
    library.folders = [
      {
        path: 'D:/Download',
        name: 'Download',
        title: 'Download',
        picked: false,
        access: 'blocked',
      },
    ]
    adding.busy!.value = { kind: 'files' }
    track(
      mount(GameUnavailableDialog, {
        props: { game: { id: 'gba:1', folder: 'D:/Download' } as LibraryGame },
        global: { plugins: [i18n] },
        attachTo: document.body,
      }),
    )
    await settle()
    const button = (key: MessageKey) =>
      [...document.querySelectorAll<HTMLElement>('button')].find(
        b => b.textContent?.trim() === i18n.global.t(key),
      )!
    expect(button('library.blocked.files').getAttribute('aria-busy')).toBe('true')
    expect(button('library.unreachable.choose').getAttribute('aria-disabled')).toBe('true')
    adding.busy!.value = null
    library.folders = []
  })
})
