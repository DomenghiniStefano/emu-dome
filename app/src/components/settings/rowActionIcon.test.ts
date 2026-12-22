import { ArrowRight, File as FileIcon, Pencil, RefreshCw, Upload } from '@lucide/vue'
import { describe, expect, it } from 'vitest'
import type { SettingKey } from '@/emu'
import { rowActionIcon } from './rowActionIcon'

describe('rowActionIcon', () => {
  it('picks the icon by the kind of the row', () => {
    expect(rowActionIcon({ type: 'screenLayout' }, 'screens.custom')).toBe(Pencil)
    expect(rowActionIcon({ type: 'touchLayout' }, 'touch.tedit')).toBe(Pencil)
    expect(rowActionIcon({ type: 'file' }, 'fx.fxfile')).toBe(FileIcon)
    expect(rowActionIcon({ type: 'action', style: 'button' }, 'presets.export')).toBe(ArrowRight)
    expect(rowActionIcon({ type: 'action', style: 'link' }, 'cores.mgbaall')).toBe(ArrowRight)
  })

  it('gives none to a kind with a control of its own, or that leads elsewhere', () => {
    expect(rowActionIcon({ type: 'toggle' }, 'video.vsync')).toBeUndefined()
    expect(rowActionIcon({ type: 'text' }, 'online.wfc')).toBeUndefined()
    expect(rowActionIcon({ type: 'bindings', table: 'remap' }, 'pad.remap')).toBeUndefined()
  })

  it('draws the actions of «Informazioni» as the design does', () => {
    const icon = (key: SettingKey) => rowActionIcon({ type: 'action', style: 'button' }, key)
    expect(icon('about.upd')).toBe(RefreshCw)
    expect(icon('about.log')).toBe(Upload)
    expect(icon('about.lic')).toBeUndefined()
    expect(icon('about.news')).toBeUndefined()
  })
})
