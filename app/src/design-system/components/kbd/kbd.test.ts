import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ChevronLeft } from '@lucide/vue'
import Kbd from './Kbd.vue'
import { KbdShape } from './variants'

describe('Kbd', () => {
  it('a glyph is named by text a screen reader reads, not by aria-label', () => {
    const w = mount(Kbd, { props: { shape: KbdShape.Dpad, icon: ChevronLeft, label: 'Left' } })
    expect(w.element.tagName).toBe('KBD')
    expect(w.element.hasAttribute('aria-label')).toBe(false)
    expect(w.find('svg').attributes('aria-hidden')).toBe('true')
    expect(w.text()).toBe('Left')
    w.unmount()
  })

  it('words come from the slot', () => {
    const w = mount(Kbd, { slots: { default: () => 'Esc' } })
    expect(w.text()).toBe('Esc')
    w.unmount()
  })
})
