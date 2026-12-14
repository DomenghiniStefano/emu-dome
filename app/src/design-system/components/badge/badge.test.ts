import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import Badge from './Badge.vue'
import { BadgeTone, badgeCount } from './variants'

describe('Badge', () => {
  it('a count writes 99+ past 99', () => {
    expect(badgeCount(2)).toBe('2')
    expect(badgeCount(99)).toBe('99')
    expect(badgeCount(100)).toBe('99+')
    const w = mount(Badge, { props: { count: 120 } })
    expect(w.text()).toBe('99+')
    w.unmount()
  })

  it('a state draws its own icon, a neutral one none', () => {
    const state = mount(Badge, {
      props: { tone: BadgeTone.Warning },
      slots: { default: () => 'Late' },
    })
    expect(state.find('svg').exists()).toBe(true)
    state.unmount()
    const neutral = mount(Badge, { slots: { default: () => 'New' } })
    expect(neutral.find('svg').exists()).toBe(false)
    neutral.unmount()
  })
})
