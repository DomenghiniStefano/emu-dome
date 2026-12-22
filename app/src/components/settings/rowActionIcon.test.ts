import { ArrowRight, Download, File as FileIcon, Pencil, Upload } from '@lucide/vue'
import { describe, expect, it } from 'vitest'
import { rowActionIcon } from './rowActionIcon'

describe('rowActionIcon', () => {
  it('picks the icon by the kind of the row', () => {
    expect(rowActionIcon({ type: 'screenLayout' }, 'screens.custom')).toBe(Pencil)
    expect(rowActionIcon({ type: 'touchLayout' }, 'touch.tedit')).toBe(Pencil)
    expect(rowActionIcon({ type: 'file' }, 'bios.bgb')).toBe(FileIcon)
    expect(rowActionIcon({ type: 'action', style: 'button' }, 'about.log')).toBe(ArrowRight)
    expect(rowActionIcon({ type: 'action', style: 'link' }, 'about.lic')).toBe(ArrowRight)
  })

  it('draws the settings file’s export and import as Saves does', () => {
    expect(rowActionIcon({ type: 'action', style: 'button' }, 'presets.export')).toBe(Upload)
    expect(rowActionIcon({ type: 'action', style: 'button' }, 'presets.importset')).toBe(Download)
  })

  it('gives none to a kind with a control of its own, or that leads elsewhere', () => {
    expect(rowActionIcon({ type: 'toggle' }, 'speed.rew')).toBeUndefined()
    expect(rowActionIcon({ type: 'text' }, 'online.wfc')).toBeUndefined()
    expect(rowActionIcon({ type: 'bindings', table: 'remap' }, 'pad.remap')).toBeUndefined()
  })
})
