import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { track, useNavHarness } from '@/design-system/components/navHarness'
import StatTile from './StatTile.vue'

useNavHarness()

describe('StatTile', () => {
  it('a value not known reads «—», never «0»; a zero stays a zero', () => {
    const unknown = track(mount(StatTile, { props: { value: null, label: 'Nel cloud' } }))
    expect(unknown.get('[data-slot="ed-stat__value"]').text()).toBe('—')
    const zero = track(mount(StatTile, { props: { value: '0', label: 'Conflitti' } }))
    expect(zero.get('[data-slot="ed-stat__value"]').text()).toBe('0')
  })
})
