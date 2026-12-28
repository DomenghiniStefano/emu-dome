import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { Bell, Search } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { key, place, scope, track, useNavHarness } from '@/design-system/components/navHarness'
import Button from './Button.vue'

useNavHarness()

describe('Button with the controller and the keyboard', () => {
  it('moves between buttons and confirms the focused one', async () => {
    const one = vi.fn()
    const two = vi.fn()
    const root = await scope(() => [
      h(Button, { onClick: one }, () => 'One'),
      h(Button, { onClick: two }, () => 'Two'),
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

  it('an unavailable one is skipped by the steps', async () => {
    const root = await scope(() => [
      h(Button, {}, () => 'One'),
      h(Button, { disabled: true }, () => 'Two'),
      h(Button, {}, () => 'Three'),
    ])
    const [a, b, c] = root.querySelectorAll<HTMLElement>('button')
    place(a!, 0, 0)
    place(b!, 20, 0)
    place(c!, 40, 0)
    a!.focus()
    dispatchNav('right')
    expect(document.activeElement).toBe(c)
  })
})

describe('Button states', () => {
  it('unavailable: aria-disabled, never disabled, and a press reaches no listener', async () => {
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
    const w = track(
      mount(Button, {
        props: { busy: true },
        attrs: { onClick: click },
        slots: { default: () => 'Save' },
        attachTo: document.body,
      }),
    )
    const el = w.get('button').element
    expect(el.getAttribute('aria-busy')).toBe('true')
    expect(el.textContent).toBe('Save')
    expect(el.querySelector('[data-spinner]')).not.toBeNull()
    el.click()
    expect(click).not.toHaveBeenCalled()
    await w.setProps({ busy: false })
    el.click()
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('an icon alone takes its label as its name, the title never doubling the tooltip', () => {
    const w = track(
      mount(Button, {
        props: { icon: Search, label: 'Search' },
        attrs: { title: 'Search', onClick: () => {} },
      }),
    )
    const el = w.get('button').element
    expect(el.getAttribute('aria-label')).toBe('Search')
    expect(el.hasAttribute('title')).toBe(false)
    expect(el.textContent).toBe('')
  })

  it('with a count: the number on the icon, «9+» past 9, hidden; the label says it', () => {
    const w = track(
      mount(Button, {
        props: { icon: Bell, label: 'Notifications: 3 unread', count: 3 },
        attrs: { onClick: () => {} },
      }),
    )
    const el = w.get('button').element
    expect(el.getAttribute('aria-label')).toBe('Notifications: 3 unread')
    const badge = el.querySelector('[data-slot="ed-btn__badge"]')
    expect(badge?.textContent).toBe('3')
    expect(badge?.getAttribute('aria-hidden')).toBe('true')
    // Still the icon alone: no words of the slot.
    expect(el.querySelector('span:not([data-slot])')).toBeNull()
  })

  it('a count past 9 reads «9+»; `dot` draws the circle with no number', async () => {
    const w = track(
      mount(Button, {
        props: { icon: Bell, label: 'Notifications: 12 unread', count: 12 },
        attrs: { onClick: () => {} },
      }),
    )
    expect(w.get('[data-slot="ed-btn__badge"]').text()).toBe('9+')
    await w.setProps({ count: undefined, dot: true })
    expect(w.get('[data-slot="ed-btn__badge"]').text()).toBe('')
    await w.setProps({ dot: false })
    expect(w.find('[data-slot="ed-btn__badge"]').exists()).toBe(false)
  })

  it('shrink: it may get narrower than its words, and so may its label', () => {
    const w = track(mount(Button, { props: { shrink: true }, slots: { default: 'crt.slangp' } }))
    const el = w.get('button').element
    expect(el.className).toContain('min-w-0')
    expect(el.className).not.toContain('flex-none')
    expect(el.firstElementChild!.className).toContain('min-w-0')
    const plain = track(mount(Button, { slots: { default: 'Save' } })).get('button').element
    expect(plain.className).toContain('flex-none')
  })
})
