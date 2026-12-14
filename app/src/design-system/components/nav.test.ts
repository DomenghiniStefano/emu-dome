// The new design system's primitives with the app's navigation (nav.ts) and their pure parts: the
// controller's steps (`dispatchNav`, what `emu://nav` calls) and the keyboard (a window listener doing
// what App.vue's does). Layout is stubbed: happy-dom computes none and nav.ts moves by bounding
// rects, so each test places the elements it moves between. Each card that adds a primitive adds
// its describe here.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { Search, Trash2 } from '@lucide/vue'
import { dispatchNav, keyToNav, useNavScope } from '@/nav'
import { Badge, BadgeTone, badgeCount } from '@/design-system/components/badge'
import {
  Button,
  ButtonEmphasis,
  ButtonTone,
  buttonVariants,
  spinnerClass,
} from '@/design-system/components/button'
import { Kbd, KbdShape } from '@/design-system/components/kbd'
import { Link, LinkPlacement } from '@/design-system/components/link'
import { tooltipDensity } from '@/design-system/components/tooltip'

const rects = new WeakMap<Element, DOMRect>()
const place = (el: Element, x: number, y: number) => rects.set(el, new DOMRect(x, y, 10, 10))

beforeAll(() => {
  HTMLElement.prototype.getBoundingClientRect = function () {
    return rects.get(this) ?? new DOMRect(0, 0, 10, 10)
  }
  HTMLElement.prototype.getClientRects = function () {
    return [this.getBoundingClientRect()] as unknown as DOMRectList
  }
  HTMLElement.prototype.scrollIntoView = () => {}
})

const appKeys = (e: KeyboardEvent) => {
  const nav = keyToNav(e)
  if (!nav) return
  e.preventDefault()
  dispatchNav(nav)
}
beforeEach(() => window.addEventListener('keydown', appKeys))

let wrapper: VueWrapper | null = null
afterEach(() => {
  window.removeEventListener('keydown', appKeys)
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

/** A scope holding `render()`'s nodes, mounted in the page. */
async function scope(render: () => ReturnType<typeof h>[]) {
  wrapper = mount(
    defineComponent({
      setup() {
        const root = ref<HTMLElement | null>(null)
        useNavScope(root, { autofocus: true })
        return () => h('div', { ref: root }, render())
      },
    }),
    { attachTo: document.body },
  )
  await nextTick()
  return wrapper.element as HTMLElement
}
const key = (code: string) =>
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', { code, key: code, bubbles: true }),
  )

describe('Button and Link with the controller and the keyboard', () => {
  it('moves between them and confirms the focused one', async () => {
    const one = vi.fn()
    const two = vi.fn()
    const root = await scope(() => [
      h(Button, { onClick: one }, () => 'One'),
      h(Link, { onClick: two }, () => 'Two'),
    ])
    const [a, b] = root.querySelectorAll<HTMLElement>('button')
    place(a!, 0, 0)
    place(b!, 20, 0)
    a!.focus()
    dispatchNav('right')
    expect(document.activeElement).toBe(b)
    dispatchNav('confirm')
    expect(two).toHaveBeenCalledTimes(1)
    key('ArrowLeft')
    expect(document.activeElement).toBe(a)
    key('Enter')
    expect(one).toHaveBeenCalledTimes(1)
  })

  it('a Link with href is an <a> nav.ts reaches', async () => {
    const root = await scope(() => [h(Link, { href: '#x' }, () => 'Help')])
    expect(root.querySelector('a')?.getAttribute('href')).toBe('#x')
    expect(document.activeElement).toBe(root.querySelector('a'))
  })
})

describe('Button states', () => {
  it('unavailable: aria-disabled, never disabled, and a press does nothing', async () => {
    const click = vi.fn()
    const root = await scope(() => [h(Button, { disabled: true, onClick: click }, () => 'Export')])
    const el = root.querySelector('button')!
    expect(el.getAttribute('aria-disabled')).toBe('true')
    expect(el.hasAttribute('disabled')).toBe(false)
    el.click()
    expect(click).not.toHaveBeenCalled()
  })

  it('busy: says so, keeps its name, drops a press and takes it again once done', async () => {
    const click = vi.fn()
    wrapper = mount(Button, {
      props: { busy: true },
      attrs: { onClick: click },
      slots: { default: () => 'Save' },
      attachTo: document.body,
    })
    const el = wrapper.get('button').element
    expect(el.getAttribute('aria-busy')).toBe('true')
    expect(el.textContent).toBe('Save')
    el.click()
    expect(click).not.toHaveBeenCalled()
    await wrapper.setProps({ busy: false })
    el.click()
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('an icon alone takes its label as its name, the title never doubling the tooltip', () => {
    wrapper = mount(Button, {
      props: { icon: Search, label: 'Search' },
      attrs: { title: 'Search', onClick: () => {} },
    })
    const el = wrapper.get('button').element
    expect(el.getAttribute('aria-label')).toBe('Search')
    expect(el.hasAttribute('title')).toBe(false)
    expect(el.textContent).toBe('')
  })

  it('the wheel takes the colour of the text it hides', () => {
    expect(spinnerClass(ButtonEmphasis.High, ButtonTone.Neutral)).toContain('text-on-accent')
    expect(spinnerClass(ButtonEmphasis.Low, ButtonTone.Danger)).toContain('text-danger')
    expect(spinnerClass(ButtonEmphasis.Medium, ButtonTone.Neutral)).toContain('text-ink')
  })

  it('Danger goes with every emphasis', () => {
    expect(buttonVariants({ emphasis: ButtonEmphasis.High, tone: ButtonTone.Danger })).toContain(
      'bg-danger-fill',
    )
    expect(buttonVariants({ emphasis: ButtonEmphasis.Medium, tone: ButtonTone.Danger })).toContain(
      'bg-danger-container',
    )
    expect(buttonVariants({ emphasis: ButtonEmphasis.Low, tone: ButtonTone.Danger })).toContain(
      'text-danger',
    )
  })

  it('carries the design system focus ring, its own slot name', () => {
    wrapper = mount(Button, { props: { icon: Trash2 }, slots: { default: () => 'Delete' } })
    const el = wrapper.get('button').element
    expect(el.hasAttribute('data-ring')).toBe(true)
    expect(el.dataset.slot).toBe('btn')
  })
})

describe('Link', () => {
  it('standalone carries its arrow, inline does not', () => {
    wrapper = mount(Link, { props: { placement: LinkPlacement.Standalone } })
    expect(wrapper.find('svg').exists()).toBe(true)
    wrapper.unmount()
    wrapper = mount(Link)
    expect(wrapper.find('svg').exists()).toBe(false)
  })
})

describe('Kbd and Badge', () => {
  it('a Kbd is a <kbd>, never focusable', () => {
    wrapper = mount(Kbd, { props: { shape: KbdShape.Face }, slots: { default: () => 'A' } })
    expect(wrapper.element.tagName).toBe('KBD')
    expect(wrapper.element.getAttribute('tabindex')).toBeNull()
  })

  it('a count writes 99+ past 99', () => {
    expect(badgeCount(2)).toBe('2')
    expect(badgeCount(99)).toBe('99')
    expect(badgeCount(100)).toBe('99+')
    wrapper = mount(Badge, { props: { count: 120 } })
    expect(wrapper.text()).toBe('99+')
  })

  it('a state draws its own icon, a neutral one none', () => {
    wrapper = mount(Badge, { props: { tone: BadgeTone.Warning }, slots: { default: () => 'Late' } })
    expect(wrapper.find('svg').exists()).toBe(true)
    wrapper.unmount()
    wrapper = mount(Badge, { slots: { default: () => 'New' } })
    expect(wrapper.find('svg').exists()).toBe(false)
  })
})

describe('Tooltip', () => {
  it('only on the desktop: not on the phone nor in TV', () => {
    document.body.innerHTML =
      '<div data-density="touch"><i id="t"></i></div><div data-layout="tv"><i id="v"></i></div><i id="d"></i>'
    expect(tooltipDensity(document.getElementById('t')!)).toBe(false)
    expect(tooltipDensity(document.getElementById('v')!)).toBe(false)
    expect(tooltipDensity(document.getElementById('d')!)).toBe(true)
  })
})
