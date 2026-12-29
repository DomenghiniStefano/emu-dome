// @vitest-environment node
import { describe, expect, it } from 'vitest'
import catalog from '@/generated/settings-catalog.json'
import {
  TOOLS,
  TOOL_IDS,
  availableTools,
  pinnedFrom,
  shortcutCode,
  splitTools,
  withPinned,
} from './toolbarTools'

const DEFAULTS = ['keytable', 'pause', 'save'] as const

describe('the tools', () => {
  it('are the options of pad.tbtools, in the same order', () => {
    const entry = catalog.entries.find(e => e.key === 'pad.tbtools')
    expect(entry?.options).toEqual(TOOL_IDS)
  })
  it('read their keys from the shortcuts table', () => {
    expect(shortcutCode('keytable')).toBe('F10')
    expect(shortcutCode('inputdisplay')).toBe('F8')
    expect(shortcutCode('screenshot')).toBe('F12')
    expect(shortcutCode('fullscreen')).toBe('F11')
    expect(shortcutCode('save')).toBe('F1')
    expect(shortcutCode('swap')).toBe('F5')
    expect(shortcutCode('layout')).toBe('F6')
    expect(shortcutCode('lid')).toBe('F7')
    expect(shortcutCode(null)).toBeNull()
  })
  it('only name keys the table has', () => {
    for (const t of TOOLS) if (t.key) expect(shortcutCode(t.key), t.id).not.toBeNull()
  })
})

describe('availableTools', () => {
  it('leaves out the DS tools on a one-screen game and rewind while it is off', () => {
    const ids = (dual: boolean, rewind: boolean) =>
      availableTools({ dualScreen: dual, rewind }).map(t => t.id)
    expect(ids(false, false)).not.toContain('swap')
    expect(ids(false, false)).not.toContain('rewind')
    expect(ids(true, true)).toEqual(expect.arrayContaining(['swap', 'layout', 'lid', 'rewind']))
  })
})

describe('pins', () => {
  it('keeps the known tools once each, in the bar’s order', () => {
    expect(pinnedFrom(['save', 'nope', 'keytable', 'save'], DEFAULTS)).toEqual(['keytable', 'save'])
  })
  it('falls back to the default for anything but a list', () => {
    expect(pinnedFrom(undefined, DEFAULTS)).toEqual([...DEFAULTS])
    expect(pinnedFrom('save', DEFAULTS)).toEqual([...DEFAULTS])
    expect(pinnedFrom([], DEFAULTS)).toEqual([])
  })
  it('pin and unpin in order', () => {
    expect(withPinned(['keytable', 'save'], 'pause', true)).toEqual(['keytable', 'pause', 'save'])
    expect(withPinned(['keytable', 'save'], 'save', false)).toEqual(['keytable'])
  })
  it('put whatever is not pinned under «Altro»', () => {
    const all = availableTools({ dualScreen: false, rewind: true })
    const { bar, more } = splitTools(all, ['pause', 'save'])
    expect(bar.map(t => t.id)).toEqual(['pause', 'save'])
    expect(more.map(t => t.id)).toContain('rewind')
    expect(more.map(t => t.id)).toContain('keytable')
    expect(bar.length + more.length).toBe(all.length)
  })
})
