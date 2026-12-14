import { describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'

vi.mock('@/emu', () => ({ emu: {} }))

// Counts read «1 shortcut», never «1 shortcuts» (vue-i18n plural forms, both languages).
const COUNTS = [
  'settings.pad.combos.value.count',
  'settings.library.hidden.value.count',
  'settings.cloud.sgames.value.count',
  // The options a core declares (`count` in the schema, from Rust: Trello #89).
  'settings.cores.mgbaall.value.count',
  'settings.cores.mdsall.value.count',
  'settings.cores.azall.value.count',
  // Ridisegno 04: a stack's «N altri avvisi».
  'ds.banners.more',
]

describe('count messages', () => {
  it.each(['en', 'it'] as const)('have a singular and a plural in %s', locale => {
    const { t } = i18n.global
    i18n.global.locale.value = locale
    for (const key of COUNTS) {
      const one = t(key, { n: 1, size: '1 MB' }, 1)
      const two = t(key, { n: 2, size: '1 MB' }, 2)
      expect(one).toMatch(/^1 /)
      expect(two).toMatch(/^2 /)
      expect(one).not.toBe(two.replace(/^2/, '1'))
    }
  })
})

// A row with a count says the number only in `value.count`: its `desc` is shown while the number
// is unknown, so it has no `{n}` and no plural form (Trello #266: «opzione.» with no number).
describe('the description beside a count', () => {
  it.each(['en', 'it'] as const)('names no number in %s', locale => {
    const messages = i18n.global.getLocaleMessage(locale) as Record<string, unknown>
    const at = (path: string) =>
      path.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)?.[p], messages)
    for (const key of COUNTS.filter(k => k.endsWith('.value.count'))) {
      const desc = at(key.replace(/\.value\.count$/, '.desc'))
      expect(typeof desc, key).toBe('string')
      expect(desc, key).not.toMatch(/\{|\|/)
    }
  })
})
