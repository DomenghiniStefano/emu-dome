import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import Badge from './Badge.vue'
import { BadgeTone } from './variants'

describe('Badge', () => {
  it('has no Count tone: a number of new things is the package count of its place', () => {
    expect(Object.values(BadgeTone)).not.toContain('count')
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
