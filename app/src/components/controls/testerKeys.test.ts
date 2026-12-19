import { describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { testerKeys } from './testerKeys'

vi.mock('@/emu', () => ({ emu: {} }))

describe('testerKeys', () => {
  it('lists the Kit’s keys in its order, named as the controller prints them', () => {
    i18n.global.locale.value = 'en'
    const keys = testerKeys('xbox')
    expect(keys.map(k => k.id)).toEqual([
      'l1',
      'l2',
      'r2',
      'r1',
      'left',
      'up',
      'down',
      'right',
      'south',
      'east',
      'west',
      'north',
      'back',
      'start',
      'l3',
      'r3',
    ])
    expect(keys.find(k => k.id === 'south')?.label).toBe('A')
    expect(keys.filter(k => k.icon).map(k => k.id)).toEqual(['left', 'up', 'down', 'right'])
  })
})
