import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { dispatchNav, focusInitial } from '@/nav'
import { scope, track, useNavHarness } from '@/design-system/components/navHarness'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { GameMissing } from '@/design-system/components/game-cover'
import ContinueCard from './ContinueCard.vue'

useNavHarness()

const game = { title: 'Pocket Quest', color: '#3d4a6d', meta: 'GBA · 14 h · today' }
const OPEN_NAME = "Pocket Quest: open the game's details"
const button = (root: Element) =>
  root.querySelector<HTMLElement>('[data-slot="ed-continue__actions"] button')!

describe('ContinueCard', () => {
  it('resumes from where it says, else plays; its button takes the name as its description', async () => {
    const root = await scope(() => [
      h(ContinueCard, { ...game, from: 'Slot 3' }),
      h(ContinueCard, { ...game, title: 'Tiny Blocks' }),
    ])
    const [saved, fresh] = [...root.querySelectorAll('[data-slot="ed-continue"]')]
    expect(button(saved!).textContent).toBe('Resume')
    expect(saved!.querySelector('[data-slot="ed-continue__from"]')!.textContent!.trim()).toBe(
      'Resumes from: Slot 3',
    )
    const title = saved!.querySelector('[data-slot="ed-card__title"]')!
    expect(button(saved!).getAttribute('aria-describedby')).toBe(title.id)
    expect(button(fresh!).textContent).toBe('Play')
    expect(fresh!.querySelector('[data-slot="ed-continue__from"]')).toBeNull()
  })

  it('the screen’s own rule wins over `from` when it gives one (`resume`)', async () => {
    const root = await scope(() => [
      h(ContinueCard, { ...game, resume: true }),
      h(ContinueCard, { ...game, title: 'Tiny Blocks', from: 'Slot 3', resume: false }),
    ])
    const [played, fresh] = [...root.querySelectorAll('[data-slot="ed-continue"]')]
    expect(button(played!).textContent).toBe('Resume')
    expect(button(fresh!).textContent).toBe('Play')
  })

  it('shows the last moment, or the save icon without one', async () => {
    const root = await scope(() => [
      h(ContinueCard, { ...game, from: 'Slot 3', shot: 'shot.png' }),
      h(ContinueCard, { ...game, from: 'Game save' }),
    ])
    const [withShot, without] = [...root.querySelectorAll('[data-slot="ed-continue__shot"]')]
    expect(withShot!.querySelector('img')!.getAttribute('src')).toBe('shot.png')
    expect(without!.querySelector('img')).toBeNull()
    expect(without!.querySelector('svg')).not.toBeNull()
  })

  it('«Resume» is High on the most recent game only', () => {
    const [lead, rest] = [true, false].map(l =>
      track(mount(ContinueCard, { props: { ...game, from: 'Slot 3', lead: l } })),
    )
    expect(lead!.findComponent(Button).props('emphasis')).toBe(ButtonEmphasis.High)
    expect(rest!.findComponent(Button).props('emphasis')).toBe(ButtonEmphasis.Medium)
  })

  it("the most recent game's «Resume» is the page's first focus", async () => {
    const root = await scope(() => [
      h(ContinueCard, { ...game, title: 'Tiny Blocks', from: 'Slot 1' }),
      h(ContinueCard, { ...game, from: 'Slot 3', lead: true }),
    ])
    focusInitial(root)
    const lead = root.querySelectorAll('[data-slot="ed-continue"]')[1]!
    expect(document.activeElement).toBe(button(lead))
  })

  it('in TV (no button) the first focus is the most recent card', async () => {
    document.documentElement.dataset.layout = 'tv'
    try {
      const root = await scope(() => [h(ContinueCard, { ...game, from: 'Slot 3', lead: true })])
      focusInitial(root)
      expect(document.activeElement).toBe(root.querySelector('[data-slot="ed-continue__open"]'))
    } finally {
      delete document.documentElement.dataset.layout
    }
  })

  it('the card opens the details; in TV A on it opens them too (a02-007 «A Apri»)', async () => {
    const onOpen = vi.fn()
    const onPlay = vi.fn()
    const root = await scope(() => [
      h(ContinueCard, { ...game, from: 'Slot 3', onOpen, onPlay }),
      h('div', { 'data-layout': 'tv' }, [
        h(ContinueCard, { ...game, from: 'Slot 3', onOpen, onPlay }),
      ]),
    ])
    const [desk, tv] = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-continue__open"]')]
    expect(desk!.getAttribute('aria-label')).toBe(OPEN_NAME)
    desk!.focus()
    dispatchNav('confirm')
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(tv!.getAttribute('aria-label')).toBe(OPEN_NAME)
    tv!.focus()
    dispatchNav('confirm')
    expect(onOpen).toHaveBeenCalledTimes(2)
    expect(onPlay).not.toHaveBeenCalled()
  })

  it('a game that cannot be reached: its button unavailable and described by why; in TV A opens', async () => {
    const onOpen = vi.fn()
    const onPlay = vi.fn()
    const root = await scope(() => [
      h('div', { 'data-layout': 'tv' }, [
        h(ContinueCard, { ...game, from: 'Slot 3', missing: GameMissing.Folder, onOpen, onPlay }),
      ]),
    ])
    const warning = root.querySelector('[data-slot="ed-field__warning"]')!
    expect(button(root).getAttribute('aria-disabled')).toBe('true')
    expect(button(root).getAttribute('aria-describedby')).toContain(warning.id)
    button(root).click()
    root.querySelector<HTMLElement>('[data-slot="ed-continue__open"]')!.focus()
    dispatchNav('confirm')
    expect(onPlay).not.toHaveBeenCalled()
    expect(onOpen).toHaveBeenCalledTimes(1)
  })
})
