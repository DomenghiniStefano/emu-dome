// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { canOpenSaveFolder } from './saveBroken'

describe('canOpenSaveFolder', () => {
  it('is offered on the desktop only', () => {
    expect(canOpenSaveFolder('desktop')).toBe(true)
    expect(canOpenSaveFolder('phone')).toBe(false)
    expect(canOpenSaveFolder(null)).toBe(false)
  })
})
