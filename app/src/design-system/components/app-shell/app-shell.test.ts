import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { Bell, Cloud, Library } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { InputTrigger } from '@/design-system/components/input'
import { Navigation } from '@/design-system/components/navigation'
import { SectionPage } from '@/design-system/components/section-page'
import AppShell from './AppShell.vue'
import AppBar from './AppBar.vue'

useNavHarness()
afterEach(() => document.documentElement.removeAttribute('data-layout'))

const items = [
  { id: 'library', label: 'Libreria', icon: Library },
  { id: 'cloud', label: 'Cloud', icon: Cloud },
]
const bell = vi.fn()
function shell(props: Record<string, unknown> = {}) {
  return h(AppShell, props, {
    nav: () => h(Navigation, { items, current: 'library', label: 'Sezioni' }),
    bar: () => h(InputTrigger, { placeholder: 'Cerca' }),
    end: () =>
      h(Button, { emphasis: ButtonEmphasis.Low, icon: Bell, label: 'Notifiche', onClick: bell }),
    default: () => h(SectionPage, { title: 'Impostazioni' }, () => h('p', 'x')),
  })
}
/** The shell's parts in the order of the page (the focus' order). */
const order = (root: HTMLElement) =>
  [...root.querySelectorAll('[data-slot="ed-shell"] > *')].map(
    el => el.getAttribute('data-slot') ?? '',
  )

describe('AppShell', () => {
  it('desktop: Navigation, top bar, page; the bell is reached and pressed', async () => {
    const root = await scope(() => [shell()])
    expect(order(root)).toEqual(['ed-shell__nav', 'ed-shell__bar', 'ed-shell__main'])
    const bar = root.querySelector('[data-slot="ed-shell__bar"]')
    expect(bar?.querySelector('[data-slot="ed-shell__end"] button')).not.toBeNull()
    root.querySelector<HTMLElement>('[data-slot="ed-shell__end"] button')?.focus()
    dispatchNav('confirm')
    expect(bell).toHaveBeenCalledTimes(1)
    // The haze lies behind the page, hidden from the screen reader.
    const main = root.querySelector('[data-slot="ed-shell__main"]')
    expect(main?.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
    // No title in the bar on the desktop: the page has its own.
    expect(bar?.querySelector('h1')).toBeNull()
  })

  it('phone: bar with the page’s title, page, then the section bar', async () => {
    const root = await scope(() => [
      h('div', { 'data-density': 'touch' }, [shell({ title: 'Impostazioni' })]),
    ])
    await nextTick()
    expect(order(root)).toEqual(['ed-shell__bar', 'ed-shell__main', 'ed-shell__nav'])
    expect(root.querySelector('[data-slot="ed-shell__bar"] h1')?.textContent).toBe('Impostazioni')
  })

  it('phone on its side: the section column first', async () => {
    const root = await scope(() => [
      h('div', { 'data-density': 'touch' }, [shell({ title: 'Libreria', rail: true })]),
    ])
    await nextTick()
    expect(order(root)[0]).toBe('ed-shell__nav')
  })

  it('a Navigation dropped and given back comes back, with the bar’s end', async () => {
    // A phone's details drop the `nav` slot; Back gives it back: the frame reads its slots at
    // each render (useSlots is not reactive).
    const withNav = ref(true)
    const withEnd = ref(false)
    const root = await scope(() => [
      h('div', { 'data-density': 'touch' }, [
        h(
          AppShell,
          { title: 'Libreria' },
          {
            ...(withNav.value
              ? { nav: () => h(Navigation, { items, current: 'library', label: 'Sezioni' }) }
              : {}),
            ...(withEnd.value
              ? { end: () => h(Button, { emphasis: ButtonEmphasis.Low, icon: Bell, label: 'N' }) }
              : {}),
            default: () => h('p', 'x'),
          },
        ),
      ]),
    ])
    await nextTick()
    expect(order(root)).toContain('ed-shell__nav')
    withNav.value = false
    await nextTick()
    expect(order(root)).not.toContain('ed-shell__nav')
    withNav.value = true
    withEnd.value = true
    await nextTick()
    expect(order(root)).toEqual(['ed-shell__bar', 'ed-shell__main', 'ed-shell__nav'])
    expect(root.querySelector('[data-slot="ed-shell__end"] button')).not.toBeNull()
  })

  it('phone, a game’s bar with the pill: 12 from the left, not the page margin', async () => {
    const root = await scope(() => [
      h('div', { 'data-density': 'touch' }, [
        h(AppShell, { game: true }, { bar: () => h('span'), default: () => h('p', 'x') }),
      ]),
    ])
    const bar = root.querySelector('[data-slot="ed-shell__bar"]')?.className ?? ''
    expect(bar).toContain('touch:pl-3')
    expect(bar).not.toContain('touch:pl-layout-margin-touch')
    // The pill hugs its words at the start on the desktop too, not the search field's width.
    expect(bar).toContain('[&>button]:justify-self-start')
  })

  it('the haze only where the page wants it (the frames: the Library, not Settings)', async () => {
    const root = await scope(() => [shell()])
    expect(root.querySelector('[data-slot="ed-haze"]')).not.toBeNull()
    const bare = await scope(() => [shell({ haze: false })])
    expect(bare.querySelector('[data-slot="ed-haze"]')).toBeNull()
  })

  it('phone: the system’s top inset is the bar’s own padding, its ground under the status bar', async () => {
    const root = await scope(() => [
      h('div', { 'data-density': 'touch' }, [
        h(AppShell, { game: true }, { bar: () => h('span'), default: () => h('p', 'x') }),
      ]),
    ])
    const bar = root.querySelector('[data-slot="ed-shell__bar"]')?.className ?? ''
    expect(bar).toContain('touch:pt-(--d-shell-bar-pt)')
    expect(bar).toContain('touch:min-h-(--d-shell-bar-min-h)')
  })

  it('phone on its side with no column: the frame keeps the notch’s side clear', async () => {
    const bare = (railEnd: boolean) =>
      scope(() => [
        h('div', { 'data-density': 'touch' }, [
          h(AppShell, { title: 'x', rail: true, railEnd }, { default: () => h('p', 'x') }),
        ]),
      ])
    const start = (await bare(false)).querySelector('[data-slot="ed-shell"]')
    expect(start?.className).toContain('touch:pl-safe-left-touch')
    expect(start?.className).not.toContain('touch:pr-safe-right-touch')
    const end = (await bare(true)).querySelector('[data-slot="ed-shell"]')
    expect(end?.className).toContain('touch:pr-safe-right-touch')
    // With the column, the column holds the inset.
    const withColumn = await scope(() => [
      h('div', { 'data-density': 'touch' }, [shell({ title: 'x', rail: true })]),
    ])
    expect(withColumn.querySelector('[data-slot="ed-shell"]')?.className).not.toContain('safe-left')
  })

  it('phone on its side, the camera on the right: the column last, after the page', async () => {
    const root = await scope(() => [
      h('div', { 'data-density': 'touch' }, [
        shell({ title: 'Libreria', rail: true, railEnd: true }),
      ]),
    ])
    await nextTick()
    expect(order(root)).toEqual(['ed-shell__bar', 'ed-shell__main', 'ed-shell__nav'])
    // Upright `railEnd` means nothing: the bar is at the bottom as always.
    const upright = await scope(() => [
      h('div', { 'data-density': 'touch' }, [shell({ title: 'Libreria', railEnd: true })]),
    ])
    await nextTick()
    expect(order(upright).at(-1)).toBe('ed-shell__nav')
  })

  it('phone, an inner page: «Indietro», the title, the actions in one row; A goes back', async () => {
    const back = vi.fn()
    const root = await scope(() => [
      h('div', { 'data-density': 'touch' }, [
        h(
          AppShell,
          { title: 'Controller e tastiera', back: true, onBack: back },
          {
            bar: () => h(Button, { emphasis: ButtonEmphasis.Low, icon: Bell, label: 'Cerca' }),
            default: () => h(SectionPage, { title: 'Controller e tastiera' }, () => h('p', 'x')),
          },
        ),
      ]),
    ])
    await nextTick()
    const bar = root.querySelector('[data-slot="ed-shell__bar"]')
    expect([...(bar?.children ?? [])].map(el => el.getAttribute('data-slot'))).toEqual([
      'ed-appbar__back',
      'ed-appbar__title',
      'ed-appbar__actions',
    ])
    expect(bar?.querySelector('h1')?.textContent).toBe('Controller e tastiera')
    const button = bar?.querySelector<HTMLElement>('[aria-label="Back"]')
    button?.focus()
    expect(document.activeElement).toBe(button)
    dispatchNav('confirm')
    expect(back).toHaveBeenCalledTimes(1)
    // With no section bar the page has nothing under it: no Navigation is drawn.
    expect(root.querySelector('[data-slot="ed-shell__nav"]')).toBeNull()
  })

  it('the way back is the phone’s only: a desktop or TV bar given `back` draws none', async () => {
    const root = await scope(() => [shell({ back: true })])
    expect(root.querySelector('[data-slot="ed-appbar__back"]')).toBeNull()
    document.documentElement.setAttribute('data-layout', 'tv')
    await new Promise(r => setTimeout(r))
    await nextTick()
    expect(root.querySelector('[data-slot="ed-appbar__back"]')).toBeNull()
  })

  it('TV: the tabs in the head with the controller’s name; it follows TV mode coming on', async () => {
    const root = await scope(() => [shell({ device: 'GamePad Ultra 2C' })])
    expect(order(root)[0]).toBe('ed-shell__nav')
    document.documentElement.setAttribute('data-layout', 'tv')
    await new Promise(r => setTimeout(r))
    await nextTick()
    const bar = root.querySelector('[data-slot="ed-shell__bar"]')
    expect(order(root)).toEqual(['ed-shell__bar', 'ed-shell__main'])
    expect(bar?.querySelector('nav')).not.toBeNull()
    expect(bar?.querySelector('[data-slot="ed-shell__device"]')?.textContent).toBe(
      'GamePad Ultra 2C',
    )
    // What the `end` slot holds (the Cloud's label) comes before the controller's name, at the far
    // right (`ed-shell__status`).
    const end = bar?.querySelector('[data-slot="ed-shell__end"]')
    expect(end?.firstElementChild?.getAttribute('aria-label')).toBe('Notifiche')
    expect(end?.lastElementChild?.getAttribute('data-slot')).toBe('ed-shell__device')
    bell.mockClear()
    end?.querySelector<HTMLElement>('button')?.focus()
    dispatchNav('confirm')
    expect(bell).toHaveBeenCalledTimes(1)
  })
})

describe('AppBar', () => {
  it('the way back, the title, the actions; the back emits on A', async () => {
    const back = vi.fn()
    const root = await scope(() => [
      h(AppBar, { title: 'Video', back: true, onBack: back }, () => h('span', 'x')),
    ])
    const bar = root.querySelector('[data-slot="ed-appbar"]')
    expect([...(bar?.children ?? [])].map(el => el.getAttribute('data-slot'))).toEqual([
      'ed-appbar__back',
      'ed-appbar__title',
      'ed-appbar__actions',
    ])
    const button = root.querySelector<HTMLElement>('[aria-label="Back"]')
    button?.focus()
    expect(document.activeElement).toBe(button)
    dispatchNav('confirm')
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('no way back without `back`', async () => {
    const root = await scope(() => [h(AppBar, { title: 'Video' })])
    expect(root.querySelector('[data-slot="ed-appbar__back"]')).toBeNull()
    expect(root.querySelector('h1')?.textContent).toBe('Video')
  })
})
