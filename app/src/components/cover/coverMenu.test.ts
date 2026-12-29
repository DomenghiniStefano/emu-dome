// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { groupAction } from './coverMenu'

describe('groupAction', () => {
  it('offers to separate a game of a family, and to regroup a separated one', () => {
    expect(groupAction({ separated: false }, true)).toBe('separate')
    expect(groupAction({ separated: true }, false)).toBe('regroup')
  })

  it('offers nothing for a game alone that was never separated', () => {
    expect(groupAction({ separated: false }, false)).toBeNull()
  })
})
