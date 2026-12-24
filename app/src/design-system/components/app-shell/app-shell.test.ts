import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { Bell, Cloud, Library } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { InputTrigger } from '@/design-system/components/input'
import { Navigation } from '@/design-system/components/navigation'
import { SectionPage } from '@/design-system/components/section-page'
import AppShell from './AppShell.vue'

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

  it('phone on its side: the section column first; a subpage’s back is named and goes back', async () => {
    const back = vi.fn()
    const root = await scope(() => [
      h('div', { 'data-density': 'touch' }, [
        shell({ title: 'Controller e tastiera', back: 'Impostazioni', rail: true, onBack: back }),
      ]),
    ])
    await nextTick()
    expect(order(root)[0]).toBe('ed-shell__nav')
    const button = root.querySelector<HTMLElement>('[aria-label="Back: Impostazioni"]')
    expect(button).not.toBeNull()
    button?.click()
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('the back is the phone’s only: a desktop or TV bar given `back` draws none', async () => {
    const root = await scope(() => [shell({ back: 'Impostazioni' })])
    expect(root.querySelector('[aria-label="Back: Impostazioni"]')).toBeNull()
    document.documentElement.setAttribute('data-layout', 'tv')
    await new Promise(r => setTimeout(r))
    await nextTick()
    expect(root.querySelector('[aria-label="Back: Impostazioni"]')).toBeNull()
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
    // The bell at the far right, after the controller's name, reached and pressed.
    const end = bar?.querySelector('[data-slot="ed-shell__end"]')
    expect(end?.lastElementChild?.getAttribute('aria-label')).toBe('Notifiche')
    expect(end?.firstElementChild?.getAttribute('data-slot')).toBe('ed-shell__device')
    bell.mockClear()
    end?.querySelector<HTMLElement>('button')?.focus()
    dispatchNav('confirm')
    expect(bell).toHaveBeenCalledTimes(1)
  })
})
