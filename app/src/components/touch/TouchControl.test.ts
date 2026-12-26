import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TouchControl as Control, TouchControlId } from '@/emu'
import { i18n } from '@/i18n'
import { dsTexts } from '@/i18n/dsTexts'
import { DS_TEXTS } from '@/design-system/lib/texts'
import TouchControl from './TouchControl.vue'

vi.mock('@/emu', () => ({ emu: {} }))

let wrapper: VueWrapper | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

const control = (id: TouchControlId): Control => ({
  id,
  x: 0.5,
  y: 0.5,
  size: 100,
  opacity: 50,
  behaviour: 'tap',
})

function draw(id: TouchControlId, props: Record<string, unknown> = {}) {
  i18n.global.locale.value = 'en'
  wrapper = mount(TouchControl, {
    props: { control: control(id), skin: 'outline', opacity: 80, interactive: true, ...props },
    global: { plugins: [i18n], provide: { [DS_TEXTS as symbol]: dsTexts } },
  })
  return wrapper
}

/** A pointer event on `el`, captured as the browser would. */
function point(el: Element, type: string) {
  const e = new Event(type, { bubbles: true, cancelable: true })
  Object.assign(e, { pointerId: 1, clientX: 0, clientY: 0 })
  el.dispatchEvent(e)
}

describe('a touch control', () => {
  it('is a key of its own pad, in the chosen style, at the user fade', () => {
    const w = draw('a')
    const pad = w.find('[data-slot="ed-pad"]')
    expect(pad.attributes('data-pad')).toBe('outline')
    expect(pad.attributes('style')).toContain('opacity: 0.4')
    const key = w.find('[data-slot="ed-pad__key"]')
    expect(key.text()).toBe('A')
    expect(key.attributes('aria-hidden')).toBe('true')
  })

  it('reports a press and a release, and shows a «hold» latched', async () => {
    const w = draw('b', { latched: true })
    const key = w.find('[data-slot="ed-pad__key"]').element as HTMLElement
    key.setPointerCapture = () => {}
    expect(key.dataset.held).toBe('true')
    point(key, 'pointerdown')
    point(key, 'pointerup')
    expect(w.emitted('down')).toEqual([['b']])
    expect(w.emitted('up')).toEqual([['b']])
  })

  it('the menu key is the one named, and opens the quick menu', async () => {
    const w = draw('menu')
    const key = w.find('[data-slot="ed-pad__key"]')
    expect(key.attributes('aria-hidden')).toBeUndefined()
    expect(key.attributes('aria-label')).toBeTruthy()
    await key.trigger('click')
    expect(w.emitted('menu')).toHaveLength(1)
  })

  it('the menu key badges the speed beside its glyph, its name unchanged', async () => {
    const w = draw('menu')
    const key = w.find('[data-slot="ed-pad__key"]')
    const name = key.attributes('aria-label')
    expect(key.find('svg').exists()).toBe(true)
    await w.setProps({ speed: '4×' })
    const badge = key.find('[data-slot="ed-badge"]')
    expect(badge.text()).toBe('4×')
    expect(badge.attributes('aria-hidden')).toBe('true')
    expect(key.find('svg').exists()).toBe(true)
    expect(key.attributes('aria-label')).toBe(name)
    await w.setProps({ speed: undefined })
    expect(key.find('[data-slot="ed-badge"]').exists()).toBe(false)
  })

  it('in the editor it only draws: no press, the menu out of the Tab order', async () => {
    const w = draw('menu', { interactive: false, selected: true })
    const key = w.find('[data-slot="ed-pad__key"]')
    expect(key.attributes('tabindex')).toBe('-1')
    await key.trigger('click')
    expect(w.emitted('menu')).toBeUndefined()
  })

  it('the d-pad lights the arms under the finger', async () => {
    const w = draw('dpad')
    const cross = w.find('[data-slot="ed-pad__dpad"]').element as HTMLElement
    let captured = false
    cross.setPointerCapture = () => (captured = true)
    cross.hasPointerCapture = () => captured
    cross.getBoundingClientRect = () => ({ left: 0, top: 0, width: 116, height: 116 }) as DOMRect
    const e = new Event('pointerdown', { bubbles: true })
    Object.assign(e, { pointerId: 1, clientX: 116, clientY: 58 })
    cross.dispatchEvent(e)
    await w.vm.$nextTick()
    expect(w.emitted('dirs')).toEqual([[['right']]])
    expect(cross.querySelectorAll('[data-held]')).toHaveLength(1)
  })

  it('a stick moves its knob and reports where it is; the C-stick shows its letter', async () => {
    const w = draw('cStick')
    expect(w.text()).toBe('C')
    const root = w.find('[data-slot="ed-pad__stick"]').element.parentElement as HTMLElement
    let captured = false
    root.setPointerCapture = () => (captured = true)
    root.hasPointerCapture = () => captured
    root.getBoundingClientRect = () => ({ left: 0, top: 0, width: 104, height: 104 }) as DOMRect
    const e = new Event('pointerdown', { bubbles: true })
    Object.assign(e, { pointerId: 1, clientX: 52, clientY: 104 })
    root.dispatchEvent(e)
    await w.vm.$nextTick()
    expect(w.emitted('stick')).toEqual([['cStick', 0, 1]])
    expect(w.find('[data-slot="ed-pad__knob"]').attributes('style')).toContain(
      'translate(0px, 24px)',
    )
  })
})
