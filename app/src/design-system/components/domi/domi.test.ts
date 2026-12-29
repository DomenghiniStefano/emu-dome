import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import Domi from './Domi.vue'
import { domiClass } from './domi'
import { DomiAction, DomiExpression } from './variants'

describe('Domi', () => {
  it('three actions in a row, an expression and the still pose, as the package writes them', () => {
    expect(
      domiClass({
        action: DomiAction.Rise,
        then: DomiAction.Wave,
        last: DomiAction.Idle,
        expression: DomiExpression.Joy,
        still: true,
      }),
    ).toEqual([
      'ed-domi',
      'ed-domi--rise',
      'ed-domi--then-wave',
      'ed-domi--last-idle',
      'is-joy',
      'is-still',
    ])
    expect(domiClass({ plain: true })).toEqual(['ed-domi', 'ed-domi--plain'])
  })

  it('is hidden from screen readers and sized in px', () => {
    const w = mount(Domi, { props: { size: 96, action: DomiAction.Wave } })
    const root = w.element as HTMLElement
    expect(root.getAttribute('aria-hidden')).toBe('true')
    expect(root.style.getPropertyValue('--ed-domi-w')).toBe('96px')
    expect(root.classList.contains('ed-domi--wave')).toBe(true)
    w.unmount()
  })

  it('draws the optional parts only when asked, in the package order', () => {
    const plain = mount(Domi)
    expect(plain.find('.ed-domi__shadow').exists()).toBe(true)
    expect(plain.find('.ed-domi__halo').exists()).toBe(false)
    expect(plain.find('.ed-domi__beam').exists()).toBe(false)
    expect(plain.find('.ed-domi__zz').exists()).toBe(false)
    plain.unmount()

    const all = mount(Domi, {
      props: { halo: true, beam: true, zz: true, shadow: false },
      slots: { held: () => h('b', 'cart') },
    })
    const kids = [...all.element.children].map(e => e.className)
    expect(kids).toEqual(['ed-domi__halo', 'ed-domi__clip', 'ed-domi__zz'])
    expect(all.find('.ed-domi__fig > .ed-domi__beam').exists()).toBe(true)
    expect(all.find('.ed-domi__fig > .ed-domi__held').text()).toBe('cart')
    all.unmount()
  })
})
