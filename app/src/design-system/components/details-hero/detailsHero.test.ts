import { describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav, focusInitial } from '@/nav'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import { MenuItem } from '@/design-system/components/menu'
import DetailsHero from './DetailsHero.vue'
import { HeroForm } from './variants'

useNavHarness()

const settle = async () => {
  for (let i = 0; i < 6; i++) await nextTick()
}

const game = {
  title: 'Pocket Quest',
  color: '#2f5d8a',
  consoleName: 'Game Boy Advance',
  meta: '14 h of play',
}
const buttons = (root: Element) => [
  ...root.querySelectorAll<HTMLElement>('[data-slot="ed-hero__actions"] button'),
]

describe('DetailsHero', () => {
  it('is a section named by the game; the focus starts on «Resume»; each action does its own', async () => {
    const onBack = vi.fn()
    const onPlay = vi.fn()
    const onFavourite = vi.fn()
    const root = await scope(() => [
      h(DetailsHero, { ...game, resume: true, favourite: true, onBack, onPlay, onFavourite }),
    ])
    const section = root.querySelector('[data-slot="ed-hero"]')!
    const title = section.querySelector('h1')!
    expect(section.getAttribute('aria-labelledby')).toBe(title.id)
    const [play, fav] = buttons(root)
    expect(document.activeElement).toBe(play)
    expect(play!.textContent).toBe('Resume')
    expect(fav!.textContent).toBe('Remove from favourites')
    dispatchNav('confirm')
    expect(onPlay).toHaveBeenCalledTimes(1)
    fav!.click()
    expect(onFavourite).toHaveBeenCalledTimes(1)
    root.querySelector<HTMLElement>('[data-slot="ed-hero__back"]')!.click()
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('a file that is gone: «Play» unavailable, described by what to do', async () => {
    const onPlay = vi.fn()
    const root = await scope(() => [h(DetailsHero, { ...game, missing: true, onPlay })])
    const [play] = buttons(root)
    const warning = root.querySelector('[data-slot="ed-field__warning"]')!
    expect(warning.textContent).toContain('The game file is gone.')
    expect(play!.getAttribute('aria-disabled')).toBe('true')
    expect(play!.getAttribute('aria-describedby')).toBe(warning.id)
    expect(play!.hasAttribute('data-nav-initial')).toBe(false)
    play!.click()
    expect(onPlay).not.toHaveBeenCalled()
  })

  it('a reason given: the warning says it and «Play» stays pressable, the screen’s way back', async () => {
    const onPlay = vi.fn()
    const reason = 'Android no longer lets EmuDome read the folder Games.'
    const root = await scope(() => [h(DetailsHero, { ...game, missing: true, reason, onPlay })])
    const [play] = buttons(root)
    const warning = root.querySelector('[data-slot="ed-field__warning"]')!
    expect(warning.textContent).toContain(reason)
    expect(play!.getAttribute('aria-disabled')).toBeNull()
    expect(play!.getAttribute('aria-describedby')).toBe(warning.id)
    play!.click()
    expect(onPlay).toHaveBeenCalledTimes(1)
  })

  it('never played: «Play»; not a favourite: «Add»; «…» opens the Menu, B closes it', async () => {
    const menu = ref(false)
    const root = await scope(() => [
      h(
        DetailsHero,
        { ...game, menu: menu.value, 'onUpdate:menu': (v: boolean) => (menu.value = v) },
        { menu: () => [h(MenuItem, {}, () => 'Choose the cover')] },
      ),
    ])
    const [play, fav, more] = buttons(root)
    expect(play!.textContent).toBe('Play')
    expect(fav!.textContent).toBe('Add to favourites')
    expect(more!.getAttribute('aria-label')).toBe('More actions')
    more!.click()
    await settle()
    expect(menu.value).toBe(true)
    expect(document.querySelector('[role="menu"]')).not.toBeNull()
    dispatchNav('back')
    await settle()
    expect(menu.value).toBe(false)
  })

  it('the phone band puts the actions after it; the scenes have neither way back nor actions', async () => {
    const root = await scope(() => [
      h(DetailsHero, { ...game, form: HeroForm.Game }),
      h(DetailsHero, { ...game, form: HeroForm.Center }, () => h('p', 'Loading')),
    ])
    const [band, scene] = [...root.querySelectorAll('[data-slot="ed-hero"]')]
    // Two copies, one shown per density: in the head except on the phone, after the band only there.
    const head = band!.querySelector('[data-slot="ed-hero__actions"]')!
    expect(head.classList).toContain('touch:hidden')
    expect(head.classList).not.toContain('hidden')
    const after = band!.nextElementSibling!
    expect(after.getAttribute('data-slot')).toBe('ed-hero__actions')
    expect([...after.classList]).toEqual(expect.arrayContaining(['hidden', 'touch:grid']))
    expect(scene!.querySelector('[data-slot="ed-hero__back"]')).toBeNull()
    expect(scene!.querySelector('[data-slot="ed-hero__actions"]')).toBeNull()
    expect(scene!.textContent).toContain('Loading')
  })

  it('is never shrunk by a column that scrolls, in every form', async () => {
    const root = await scope(() =>
      Object.values(HeroForm).map(form => h(DetailsHero, { ...game, form })),
    )
    const heroes = [...root.querySelectorAll('[data-slot="ed-hero"]')]
    expect(heroes).toHaveLength(Object.values(HeroForm).length)
    for (const hero of heroes) expect(hero.classList).toContain('shrink-0')
  })

  it("its way back is not underlined, as the Kit's `ed-hero__back`", async () => {
    const root = await scope(() => [h(DetailsHero, { ...game, onBack: vi.fn() })])
    expect(root.querySelector('[data-slot="ed-hero__back"]')!.classList).toContain('no-underline')
  })

  it('the Game form focuses and opens the copy that is laid out, one per density', async () => {
    const menu = ref(false)
    const root = await scope(() => [
      h(
        DetailsHero,
        {
          ...game,
          form: HeroForm.Game,
          menu: menu.value,
          'onUpdate:menu': (v: boolean) => (menu.value = v),
        },
        { menu: () => h(MenuItem, {}, () => 'Hide') },
      ),
    ])
    const [head, after] = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-hero__actions"]')]
    const rects = HTMLElement.prototype.getClientRects
    // happy-dom lays nothing out: a copy is «laid out» when CSS would show it at that density.
    const showOnly = (shown: HTMLElement) =>
      vi.spyOn(HTMLElement.prototype, 'getClientRects').mockImplementation(function (
        this: HTMLElement,
      ) {
        return shown.contains(this) ? rects.call(shown) : ([] as unknown as DOMRectList)
      })
    const cases: [HTMLElement, HTMLElement][] = [
      [head!, after!],
      [after!, head!],
    ]
    for (const [shown, hidden] of cases) {
      const spy = showOnly(shown)
      ;(document.activeElement as HTMLElement | null)?.blur()
      focusInitial(root)
      expect(shown.contains(document.activeElement)).toBe(true)
      expect(hidden.contains(document.activeElement)).toBe(false)
      menu.value = true
      await settle()
      expect(document.querySelectorAll('[role="menu"]')).toHaveLength(1)
      menu.value = false
      await settle()
      spy.mockRestore()
    }
  })
})
