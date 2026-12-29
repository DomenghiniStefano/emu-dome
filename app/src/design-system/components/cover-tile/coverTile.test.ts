import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import type { RemoteDownload } from '@/design-system/components/game'
import { GameMissing } from '@/design-system/components/game-cover'
import { MenuItem } from '@/design-system/components/menu'
import CoverTile from './CoverTile.vue'

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}
afterEach(() => {
  delete document.documentElement.dataset.layout
})

const game = { title: 'Pocket Quest', color: '#3d4a6d', console: 'GBA', meta: '14 h · today' }
const open = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-slot="ed-tile__open"]')!

describe('CoverTile', () => {
  it('A on the tile opens the details; its link and its buttons are named after the game', async () => {
    const onOpen = vi.fn()
    const root = await scope(() => [h(CoverTile, { ...game, resume: true, onOpen })])
    expect(open(root).getAttribute('aria-label')).toBe('Open the details of Pocket Quest')
    expect(
      root.querySelector('[data-slot="ed-tile__actions"] button')!.getAttribute('aria-label'),
    ).toBe('Resume: Pocket Quest')
    open(root).focus()
    dispatchNav('confirm')
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('in TV X plays without the details; on the desktop it does nothing and goes on', async () => {
    const onPlay = vi.fn()
    const root = await scope(() => [
      h('div', { 'data-layout': 'tv' }, [h(CoverTile, { ...game, onPlay })]),
      h(CoverTile, { ...game, title: 'Desk', onPlay }),
    ])
    const [tv, desk] = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-tile__open"]')]
    tv!.focus()
    dispatchNav('more')
    expect(onPlay).toHaveBeenCalledTimes(1)
    const x = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    desk!.dispatchEvent(x)
    expect(onPlay).toHaveBeenCalledTimes(1)
    expect(x.defaultPrevented).toBe(false)
  })

  it('a game that cannot be reached says why, and neither its button nor X plays it', async () => {
    const onPlay = vi.fn()
    const root = await scope(() => [
      h('div', { 'data-layout': 'tv' }, [
        h(CoverTile, { ...game, missing: GameMissing.Folder, onPlay }),
      ]),
    ])
    const warning = root.querySelector('[data-slot="ed-field__warning"]')!
    expect(warning.textContent).toContain('Folder not reachable')
    const play = root.querySelector<HTMLElement>('[data-slot="ed-tile__actions"] button')!
    expect(play.getAttribute('aria-disabled')).toBe('true')
    expect(play.getAttribute('aria-describedby')).toBe(warning.id)
    play.click()
    open(root).focus()
    dispatchNav('more')
    expect(onPlay).not.toHaveBeenCalled()
  })

  it('writes the versions before the meta, and a game only on Drive its neutral note', async () => {
    const root = await scope(() => [
      h(CoverTile, { ...game, versions: 3 }),
      h(CoverTile, { ...game, remote: '1.8 GB' }),
    ])
    const metas = [...root.querySelectorAll('[data-slot="ed-tile__meta"]')]
    expect(metas[0]!.textContent).toBe('GBA · 3 versions · 14 h · today')
    expect(metas[1]!.textContent).toBe('GBA · 1.8 GB')
    expect(root.querySelector('[data-slot="ed-cover__badges"]')!.parentElement).not.toBeNull()
    expect(root.textContent).toContain('On Google Drive')
    expect(root.querySelectorAll('[data-slot="ed-field__warning"]')).toHaveLength(0)
  })

  it('«…» opens its Menu', async () => {
    let menu = false
    const root = await scope(() => [
      h(
        CoverTile,
        { ...game, menu, 'onUpdate:menu': (v: boolean) => (menu = v) },
        { menu: () => [] },
      ),
    ])
    const more = root.querySelector<HTMLElement>('[aria-label="More actions: Pocket Quest"]')!
    more.click()
    await nextTick()
    expect(menu).toBe(true)
  })

  it('in TV A opens the details and never plays; Start (the screen) opens the Menu with the game, B closes it', async () => {
    document.documentElement.dataset.layout = 'tv'
    const onOpen = vi.fn()
    const onPlay = vi.fn()
    const menu = ref(false)
    const root = await scope(() => [
      h(
        CoverTile,
        {
          ...game,
          resume: true,
          onOpen,
          onPlay,
          menu: menu.value,
          'onUpdate:menu': (v: boolean) => (menu.value = v),
        },
        { menu: () => [h(MenuItem, {}, () => 'Choose the cover')] },
      ),
    ])
    open(root).focus()
    dispatchNav('confirm')
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onPlay).not.toHaveBeenCalled()
    menu.value = true
    await settle()
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('Pocket Quest')
    expect(dialog.querySelector('[role="menu"]')).not.toBeNull()
    dispatchNav('back')
    await settle()
    expect(menu.value).toBe(false)
  })

  it('the controller’s Start opens the Menu of the focused tile, where it has one', async () => {
    const menu = ref(false)
    const onOpen = vi.fn()
    const root = await scope(() => [
      h(
        CoverTile,
        { ...game, onOpen, menu: menu.value, 'onUpdate:menu': (v: boolean) => (menu.value = v) },
        { menu: () => [h(MenuItem, {}, () => 'Choose the cover')] },
      ),
    ])
    open(root).focus()
    dispatchNav('start')
    expect(menu.value).toBe(true)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('a game only on Drive is no fault: no warning, its «Play» plays and X in TV too', async () => {
    const onPlay = vi.fn()
    const root = await scope(() => [
      h('div', { 'data-layout': 'tv' }, [h(CoverTile, { ...game, remote: '1.8 GB', onPlay })]),
    ])
    const play = root.querySelector<HTMLElement>('[data-slot="ed-tile__actions"] button')!
    expect(play.hasAttribute('aria-disabled')).toBe(false)
    expect(play.hasAttribute('aria-describedby')).toBe(false)
    play.click()
    open(root).focus()
    dispatchNav('more')
    expect(onPlay).toHaveBeenCalledTimes(2)
  })

  it('a Drive-only tile with «Download» offers it in place of «Play», and «Cancel» while moving', async () => {
    const onDownload = vi.fn()
    const onStop = vi.fn()
    const download = { name: 'Download to this computer: Pocket Quest', words: 'Download' }
    const root = await scope(() => [
      h(CoverTile, { ...game, remote: '1.8 GB', download, onDownload }),
      h(CoverTile, {
        ...game,
        remote: '1.8 GB',
        download: { ...download, stop: { name: 'Cancel: Pocket Quest', words: 'Cancel' } },
        onStop,
      }),
    ])
    const [first, second] = [
      ...root.querySelectorAll<HTMLElement>('[data-slot="ed-tile__actions"] button'),
    ]
    expect(first!.getAttribute('aria-label')).toBe(download.name)
    first!.click()
    second!.click()
    expect(onDownload).toHaveBeenCalledOnce()
    expect(onStop).toHaveBeenCalledOnce()
    expect(root.textContent).not.toContain('Play')
  })

  it('«Download», «Cancel» and then «Play» are one button, so the focus stays', async () => {
    const download = { name: 'Download: Pocket Quest', words: 'Download' }
    const state = ref<RemoteDownload | undefined>(download)
    const root = await scope(() => [h(CoverTile, { ...game, download: state.value })])
    const button = root.querySelector<HTMLElement>('[data-slot="ed-tile__actions"] button')!
    button.focus()
    state.value = { ...download, stop: { name: 'Cancel: Pocket Quest', words: 'Cancel' } }
    await nextTick()
    expect(document.activeElement).toBe(button)
    expect(button.getAttribute('aria-label')).toBe('Cancel: Pocket Quest')
    state.value = undefined
    await nextTick()
    expect(document.activeElement).toBe(button)
    expect(button.getAttribute('aria-label')).toBe('Play: Pocket Quest')
  })

  it('X with nothing to do lets the right click through untouched', async () => {
    const root = await scope(() => [
      h('div', { 'data-layout': 'tv' }, [h(CoverTile, { ...game, missing: GameMissing.Folder })]),
    ])
    const x = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    open(root).dispatchEvent(x)
    expect(x.defaultPrevented).toBe(false)
  })
})
