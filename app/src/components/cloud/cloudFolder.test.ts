// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { CloudFolder } from '@/emu'
import { firstChoice, nameReady } from './cloudFolder'

const folder = (id: string, current = false): CloudFolder => ({
  id,
  name: id,
  modified: 0,
  devices: [],
  current,
})

describe('cloudFolder', () => {
  it('sends a name only with something left once trimmed', () => {
    expect(nameReady('EmuDome')).toBe(true)
    expect(nameReady('  Giochi ')).toBe(true)
    expect(nameReady('   ')).toBe(false)
    expect(nameReady('')).toBe(false)
  })

  it('chooses the folder in use first, else the oldest found', () => {
    expect(firstChoice([])).toBeNull()
    expect(firstChoice([folder('a'), folder('b')])).toBe('a')
    expect(firstChoice([folder('a'), folder('b', true)])).toBe('b')
  })
})
