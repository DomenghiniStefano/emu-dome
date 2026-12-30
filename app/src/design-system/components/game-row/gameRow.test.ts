import { describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import { ButtonEmphasis } from '@/design-system/components/button'
import type { RemoteDownload } from '@/design-system/components/game'
import { GameMissing } from '@/design-system/components/game-cover'
import GameRow from './GameRow.vue'
import { GameRowKind } from './variants'

useNavHarness()

const game = { title: 'Pocket Quest', color: '#3d4a6d', console: 'GBA', meta: '14 h · today' }

describe('GameRow', () => {
  it("A on the row opens the details, its name the row's words; → reaches «Play», which plays", async () => {
    const onOpen = vi.fn()
    const onPlay = vi.fn()
    const root = await scope(() => [h(GameRow, { ...game, versions: 2, onOpen, onPlay })])
    const open = root.querySelector<HTMLElement>('[data-slot="ed-gamerow__open"]')!
    const play = root.querySelector<HTMLElement>('[aria-label="Play: Pocket Quest"]')!
    expect(open.textContent).toBe('Pocket QuestGBA · 2 versions · 14 h · today')
    place(open, 0, 0)
    place(play, 100, 0)
    open.focus()
    dispatchNav('confirm')
    expect(onOpen).toHaveBeenCalledTimes(1)
    dispatchNav('right')
    expect(document.activeElement).toBe(play)
    dispatchNav('confirm')
    expect(onPlay).toHaveBeenCalledTimes(1)
  })

  it('both kinds centre cover, text and end in the row (a02-000, a08-020), not top-aligned', async () => {
    for (const kind of [GameRowKind.Game, GameRowKind.Saves]) {
      const root = await scope(() => [h(GameRow, { ...game, kind })])
      const row = root.querySelector<HTMLElement>('[data-slot="ed-item"]')!
      expect(row.classList).toContain('items-center')
      expect(row.classList).not.toContain('items-start')
    }
  })

  it('«Download» turning into «Cancel» is the same button, so the focus stays', async () => {
    const download = { name: 'Download: Pocket Quest', words: 'Download' }
    const moving = { ...download, stop: { name: 'Cancel: Pocket Quest', words: 'Cancel' } }
    for (const downloadEmphasis of [undefined, ButtonEmphasis.High]) {
      const state = ref<RemoteDownload>(download)
      const root = await scope(() => [
        h(GameRow, { ...game, download: state.value, downloadEmphasis }),
      ])
      const button = root.querySelector<HTMLElement>('[aria-label="Download: Pocket Quest"]')!
      button.focus()
      state.value = moving
      await nextTick()
      expect(document.activeElement).toBe(button)
      expect(button.getAttribute('aria-label')).toBe(moving.stop.name)
    }
  })

  it('with `resume` its button is «Resume», and plays', async () => {
    const onPlay = vi.fn()
    const root = await scope(() => [h(GameRow, { ...game, resume: true, onPlay })])
    expect(root.querySelector('[aria-label="Play: Pocket Quest"]')).toBeNull()
    root.querySelector<HTMLElement>('[aria-label="Resume: Pocket Quest"]')!.click()
    expect(onPlay).toHaveBeenCalledTimes(1)
  })

  it('a game that cannot be reached says why, and «Play» does nothing', async () => {
    const onPlay = vi.fn()
    const root = await scope(() => [h(GameRow, { ...game, missing: GameMissing.Folder, onPlay })])
    const warning = root.querySelector('[data-slot="ed-field__warning"]')!
    const play = root.querySelector<HTMLElement>('[aria-label="Play: Pocket Quest"]')!
    expect(warning.textContent).toContain('Folder not reachable')
    expect(play.getAttribute('aria-disabled')).toBe('true')
    expect(play.getAttribute('aria-describedby')).toBe(warning.id)
    play.click()
    expect(onPlay).not.toHaveBeenCalled()
  })

  it('a game only on Drive: the cloud note is its line, no warning, «Play» plays', async () => {
    const onPlay = vi.fn()
    const root = await scope(() => [h(GameRow, { ...game, remote: '1.8 GB', onPlay })])
    const sub = root.querySelector('[data-slot="ed-item__sub"]')!
    expect(sub.textContent).toBe('On Google Drive · 1.8 GB')
    expect(sub.querySelector('svg')).not.toBeNull()
    expect(root.querySelector('[data-slot="ed-field__warning"]')).toBeNull()
    const play = root.querySelector<HTMLElement>('[aria-label="Play: Pocket Quest"]')!
    expect(play.hasAttribute('aria-disabled')).toBe(false)
    play.click()
    expect(onPlay).toHaveBeenCalledTimes(1)
  })

  it("in the Saves the whole row opens the game's saves; the open one is where you are", async () => {
    const onOpen = vi.fn()
    const root = await scope(() => [
      h(GameRow, {
        ...game,
        kind: GameRowKind.Saves,
        meta: 'Game + 3 quick · 2.4 MB',
        current: true,
        setAside: true,
        onOpen,
      }),
    ])
    const row = root.querySelector<HTMLElement>('[data-slot="ed-item"]')!
    expect(row.tagName).toBe('BUTTON')
    expect(row.getAttribute('aria-current')).toBe('true')
    expect(row.textContent).toContain('Set aside')
    // «Set aside» at the row's end on the desktop, under the sub line on the phone and in TV.
    const under = row.querySelector('[data-slot="ed-item__text"] [data-slot="ed-gamerow__aside"]')!
    const end = row.querySelector('[data-slot="ed-item__trail"] [data-slot="ed-gamerow__aside"]')!
    expect([...under.classList]).toEqual(
      expect.arrayContaining(['hidden', 'touch:flex', 'tv:flex']),
    )
    expect([...end.classList]).toEqual(
      expect.arrayContaining(['flex', 'touch:hidden', 'tv:hidden']),
    )
    dispatchNav('confirm')
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('«Scegli il gioco» (pick): no chevron; the chosen game ends with a check, without the mark on the phone', async () => {
    const root = await scope(() => [
      h(GameRow, {
        ...game,
        kind: GameRowKind.Saves,
        meta: 'Game Boy Advance',
        pick: true,
        current: true,
      }),
      h(GameRow, {
        ...game,
        title: 'Star Pilot',
        kind: GameRowKind.Saves,
        meta: 'Game Boy Advance',
        pick: true,
      }),
    ])
    const [chosen, other] = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')]
    expect(root.querySelector('[class*="lucide-chevron-right"]')).toBeNull()
    expect(
      chosen!.querySelector('[data-slot="ed-item__trail"] [class*="lucide-check"]'),
    ).not.toBeNull()
    expect(other!.querySelector('[class*="lucide-check"]')).toBeNull()
    expect(chosen!.classList).toContain('touch:after:hidden')
  })

  it('a Saves row that opens a page has its chevron', async () => {
    const root = await scope(() => [
      h(GameRow, { ...game, kind: GameRowKind.Saves, meta: 'Game · 32 kB' }),
    ])
    expect(root.querySelector('[class*="lucide-chevron-right"]')).not.toBeNull()
  })
})
