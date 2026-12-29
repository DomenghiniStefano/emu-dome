import { afterEach, describe, expect, it, vi } from 'vitest'
import { i18n, t } from '@/i18n'
import {
  type DateContext,
  dateTimeText,
  dayText,
  daysBefore,
  durationText,
  midDateTimeText,
  sizeText,
  speedText,
} from './formats'

// i18n/index.ts follows `general.lang` through the bridge, which reads Tauri's internals.
vi.mock('@/emu', () => ({ emu: { settings: { onChanged: () => Promise.resolve(() => {}) } } }))

afterEach(() => {
  i18n.global.locale.value = 'en'
})

const ROME = 'Europe/Rome'
const NEW_YORK = 'America/New_York'
// 17 Dec 2026, 10:00 UTC: 11:00 in Rome, 05:00 in New York.
const NOW = Date.UTC(2026, 11, 17, 10, 0)
const it_ = (timeZone: string, now = NOW): DateContext => ({ locale: 'it', timeZone, now })

describe('dateTimeText', () => {
  it('writes today, yesterday and a date with the time, as the Kit does', () => {
    i18n.global.locale.value = 'it'
    expect(dateTimeText(Date.UTC(2026, 11, 17, 17, 32), it_(ROME), t)).toBe('Oggi, 18:32')
    expect(dateTimeText(Date.UTC(2026, 11, 16, 21, 10), it_(ROME), t)).toBe('Ieri, 22:10')
    expect(dateTimeText(Date.UTC(2026, 10, 3, 8, 5), it_(ROME), t)).toBe('3 nov, 09:05')
  })
  it('writes the year only when it is not the current one', () => {
    i18n.global.locale.value = 'it'
    expect(dateTimeText(Date.UTC(2025, 10, 3, 8, 5), it_(ROME), t)).toBe('3 nov 2025, 09:05')
  })
  it('counts the day in the zone it is given, not the machine’s', () => {
    i18n.global.locale.value = 'it'
    // 16 Dec 23:30 UTC: already the 17th in Rome, still the 16th in New York.
    const late = Date.UTC(2026, 11, 16, 23, 30)
    expect(dateTimeText(late, it_(ROME), t)).toBe('Oggi, 00:30')
    expect(dateTimeText(late, it_(NEW_YORK), t)).toBe('Ieri, 18:30')
  })
  it('speaks the language it is given', () => {
    const ctx = { locale: 'en', timeZone: ROME, now: NOW }
    expect(dateTimeText(Date.UTC(2026, 11, 17, 17, 32), ctx, t)).toBe('Today, 06:32 PM')
  })
})

describe('midDateTimeText', () => {
  it('starts today and yesterday in lower case, a date as it is', () => {
    i18n.global.locale.value = 'it'
    expect(midDateTimeText(Date.UTC(2026, 11, 17, 17, 32), it_(ROME), t)).toBe('oggi, 18:32')
    expect(midDateTimeText(Date.UTC(2026, 11, 16, 21, 10), it_(ROME), t)).toBe('ieri, 22:10')
    expect(midDateTimeText(Date.UTC(2026, 10, 3, 8, 5), it_(ROME), t)).toBe('3 nov, 09:05')
  })
})

describe('dayText', () => {
  it('writes the day alone for a short line: oggi, ieri, 7 dic', () => {
    i18n.global.locale.value = 'it'
    expect(dayText(Date.UTC(2026, 11, 17, 6), it_(ROME), t)).toBe('oggi')
    expect(dayText(Date.UTC(2026, 11, 16, 6), it_(ROME), t)).toBe('ieri')
    expect(dayText(Date.UTC(2026, 11, 7, 6), it_(ROME), t)).toBe('7 dic')
    expect(dayText(Date.UTC(2025, 11, 7, 6), it_(ROME), t)).toBe('7 dic 2025')
  })
  it('never says «3 giorni fa»', () => {
    i18n.global.locale.value = 'it'
    expect(dayText(Date.UTC(2026, 11, 14, 6), it_(ROME), t)).toBe('14 dic')
  })
})

describe('daysBefore', () => {
  it('crosses a month and a year by calendar days', () => {
    const ctx = it_(ROME, Date.UTC(2027, 0, 1, 12))
    expect(daysBefore(Date.UTC(2026, 11, 31, 12), ctx)).toBe(1)
    expect(daysBefore(Date.UTC(2026, 10, 30, 12), it_(ROME, Date.UTC(2026, 11, 1, 12)))).toBe(1)
  })
  it('counts a day across the change to summer time as one', () => {
    // 29 Mar 2026: Rome moves to UTC+2 at 01:00 UTC. 23:30 on the 28th (CET) and on the 29th
    // (CEST) are 23 hours apart.
    const ctx = it_(ROME, Date.UTC(2026, 2, 29, 21, 30))
    expect(daysBefore(Date.UTC(2026, 2, 28, 22, 30), ctx)).toBe(1)
  })
})

describe('durationText', () => {
  it('writes hours and minutes', () => {
    i18n.global.locale.value = 'it'
    expect(durationText(14 * 3600 + 20 * 60, t)).toBe('14 h 20 min')
    expect(durationText(32 * 60, t)).toBe('32 min')
    expect(durationText(14 * 3600, t)).toBe('14 h')
    expect(durationText(14 * 3600 + 20 * 60, t, true)).toBe('14 h')
  })
})

describe('sizeText', () => {
  it('writes a size with a non-breaking space before the unit', () => {
    expect(sizeText(1.8 * 1024 ** 3, 'it')).toBe('1,8 GB')
    expect(sizeText(32 * 1024, 'it')).toBe('32 kB')
    expect(sizeText(1.8 * 1024 ** 2, 'en')).toBe('1.8 MB')
    expect(sizeText(512, 'it')).not.toMatch(/ /)
  })
})

describe('speedText', () => {
  it('writes a factor, never a percentage', () => {
    i18n.global.locale.value = 'it'
    expect(speedText(4, 'it', t)).toBe('4×')
    expect(speedText(0.5, 'it', t)).toBe('0,5×')
    expect(speedText(0.5, 'en', t)).toBe('0.5×')
  })
})
