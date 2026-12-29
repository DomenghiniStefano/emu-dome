import { describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { AppShell } from '@/design-system/components/app-shell'
import { dispatchNav } from '@/nav'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import { Button } from '@/design-system/components/button'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { Link, LinkPlacement } from '@/design-system/components/link'
import SectionPage from './SectionPage.vue'

useNavHarness()

describe('SectionPage', () => {
  it('is a main named by its title, with its lead and its blocks', async () => {
    const root = await scope(() => [
      h(SectionPage, { title: 'Video', lead: 'Come si vede il gioco.' }, () => [
        h(LabelledBlock, { title: 'Immagine' }, () => h('p', 'x')),
      ]),
    ])
    const main = root.querySelector('main')
    const id = main?.getAttribute('aria-labelledby') ?? ''
    expect(root.querySelector(`[id="${id}"]`)?.textContent?.trim()).toBe('Video')
    expect(root.querySelector('h1')?.tagName).toBe('H1')
    expect(root.textContent).toContain('Come si vede il gioco.')
    expect(root.querySelector('h2')?.textContent).toBe('Immagine')
  })

  it('Ridisegno 2 · 05: an inner page: its head the AppBar, the round way back first, pressed with A', async () => {
    const back = vi.fn()
    const root = await scope(() => [
      h(SectionPage, {
        title: 'Spazio',
        lead: 'Cosa occupa.',
        back: true,
        as: 'div',
        onBack: back,
      }),
    ])
    expect(root.querySelector('main')).toBeNull()
    const bar = root.querySelector('[data-slot="ed-appbar"]')
    const way = bar?.querySelector('[data-slot="ed-appbar__back"]')
    expect(way?.getAttribute('aria-label')).toBe('Back')
    // The AppBar's title names the page; the lead stays under it.
    const id = root.querySelector('[data-slot="ed-page"]')?.getAttribute('aria-labelledby') ?? ''
    expect(bar?.querySelector(`[id="${id}"]`)?.textContent?.trim()).toBe('Spazio')
    expect(root.querySelector('[data-slot="ed-page__lead"]')?.textContent).toBe('Cosa occupa.')
    expect(document.activeElement).toBe(way)
    dispatchNav('confirm')
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('an inner page inside an AppShell tells it, and hides its own AppBar on the phone', async () => {
    const back = vi.fn()
    const root = await scope(() => [
      h('div', { 'data-density': 'touch' }, [
        h(AppShell, { title: 'Impostazioni' }, () =>
          h(SectionPage, { title: 'Spazio', back: true, onBack: back }),
        ),
      ]),
    ])
    await nextTick()
    const shellBar = root.querySelector('[data-slot="ed-shell__bar"]')
    expect(shellBar?.querySelector('[data-slot="ed-appbar__title"]')?.textContent).toBe('Spazio')
    const pageBar = root.querySelector('[data-slot="ed-page"] [data-slot="ed-appbar"]')
    expect(pageBar?.classList).toContain('touch:hidden')
    shellBar?.querySelector<HTMLElement>('[data-slot="ed-appbar__back"]')?.click()
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('its page actions are reached and pressed with the controller', async () => {
    const add = vi.fn()
    await scope(() => [
      h(
        SectionPage,
        { title: 'Libreria' },
        { actions: () => h(Button, { onClick: add }, () => '+') },
      ),
    ])
    dispatchNav('confirm')
    expect(add).toHaveBeenCalledTimes(1)
  })
})

describe('LabelledBlock', () => {
  it('a Link on the right wins over an aside, and is reached with the controller', async () => {
    const go = vi.fn()
    const root = await scope(() => [
      h(
        LabelledBlock,
        { title: 'Salvataggi rapidi', aside: 'Valgono per tutti i giochi' },
        {
          link: () =>
            h(Link, { placement: LinkPlacement.Standalone, onClick: go }, () => 'Tutti gli slot'),
          default: () => h('p', 'x'),
        },
      ),
    ])
    expect(root.textContent).not.toContain('Valgono per tutti i giochi')
    dispatchNav('confirm')
    expect(go).toHaveBeenCalledTimes(1)
  })

  it('without a head the title stays a heading for the screen reader; level 3 deeper', async () => {
    const root = await scope(() => [
      h(LabelledBlock, { title: 'Tutti gli slot', hideTitle: true }, () => h('p', 'x')),
      h(LabelledBlock, { title: 'Dentro', level: 3, note: 'Una nota.' }, () => h('p', 'y')),
    ])
    expect(root.querySelector('h2')?.textContent).toBe('Tutti gli slot')
    expect(root.querySelector('[data-slot="ed-block__head"] h2')).toBeNull()
    expect(root.querySelector('h3')?.textContent).toBe('Dentro')
    expect(root.querySelector('[data-slot="ed-block__note"]')?.textContent).toBe('Una nota.')
    // The section stays unnamed: not a region of its own.
    expect(root.querySelector('section')?.hasAttribute('aria-labelledby')).toBe(false)
  })
})
