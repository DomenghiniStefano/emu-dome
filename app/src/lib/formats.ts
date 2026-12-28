// The common data formats (Kit PATTERNS «Testi › Forma»), pure: dates, durations, sizes and
// speeds as every screen writes them. The language and the time zone are always given by the
// caller, never read from the machine here; the words come from the message files through `t`
// (i18n/labels.ts hands in the interface's language, its `t` and the user's zone).
//
// - a date with its time: «Oggi, 18:32», «Ieri, 22:10», «3 nov, 09:05» (the year only when it is
//   not the current one); inside a sentence «oggi» and «ieri» start in lower case;
// - the day alone, in the short lines under a name (a tile, a row): «oggi», «ieri», «7 dic»; never
//   «3 giorni fa»;
// - a duration: «14 h 20 min» (short: «14 h», for a tile);
// - a size: «1,8 GB», a non-breaking space before the unit;
// - a speed: «4×», «0,5×», never a percentage.
import type { Translate } from '@/i18n/typed'

/** Where a date is written: the interface's language, the user's time zone, the present time. */
export interface DateContext {
  locale: string
  timeZone: string
  now: number
}

/** The calendar day of `ms` in `timeZone`, as a number of days (comparable, not a date). */
function dayNumber(ms: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(ms))
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find(p => p.type === type)?.value)
  return Date.UTC(part('year'), part('month') - 1, part('day')) / 86_400_000
}

/** Calendar days from `ms` back to `now` in the context's zone: 0 the same day, 1 the day before. */
export function daysBefore(ms: number, ctx: DateContext): number {
  return dayNumber(ctx.now, ctx.timeZone) - dayNumber(ms, ctx.timeZone)
}

const yearOf = (ms: number, timeZone: string) =>
  new Intl.DateTimeFormat('en', { timeZone, year: 'numeric' }).format(new Date(ms))

/** «3 nov», with the year when it is not the current one («3 nov 2025»). */
export function shortDateText(ms: number, ctx: DateContext): string {
  const thisYear = yearOf(ms, ctx.timeZone) === yearOf(ctx.now, ctx.timeZone)
  return new Intl.DateTimeFormat(ctx.locale, {
    timeZone: ctx.timeZone,
    day: 'numeric',
    month: 'short',
    ...(thisYear ? {} : { year: 'numeric' }),
  }).format(new Date(ms))
}

/** «18:32» (in English «06:32 PM»). */
export function timeText(ms: number, ctx: DateContext): string {
  return new Intl.DateTimeFormat(ctx.locale, {
    timeZone: ctx.timeZone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms))
}

/** A date with its time: «Oggi, 18:32», «Ieri, 22:10», «3 nov, 09:05». */
export function dateTimeText(ms: number, ctx: DateContext, t: Translate): string {
  const days = daysBefore(ms, ctx)
  const at = timeText(ms, ctx)
  if (days <= 0) return t('format.date.today', { time: at })
  if (days === 1) return t('format.date.yesterday', { time: at })
  return t('format.date.dated', { date: shortDateText(ms, ctx), time: at })
}

/** `dateTimeText` inside a sentence: «oggi, 11:06», «ieri, 12:06»; a date as it is. */
export function midDateTimeText(ms: number, ctx: DateContext, t: Translate): string {
  const label = dateTimeText(ms, ctx, t)
  return daysBefore(ms, ctx) <= 1 ? label.charAt(0).toLocaleLowerCase() + label.slice(1) : label
}

/** The day alone, for a short line under a name: «oggi», «ieri», «7 dic». */
export function dayText(ms: number, ctx: DateContext, t: Translate): string {
  const days = daysBefore(ms, ctx)
  if (days <= 0) return t('format.day.today')
  if (days === 1) return t('format.day.yesterday')
  return shortDateText(ms, ctx)
}

/** A duration: «14 h 20 min», «32 min», «14 h»; `short` drops the minutes past the first hour. */
export function durationText(secs: number, t: Translate, short = false): string {
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  if (h === 0) return t('library.time.minutes', { m })
  if (short || m === 0) return t('library.time.hours', { h })
  return t('library.time.hoursMinutes', { h, m })
}

const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const

/** A size in 1024 steps: «8 kB», «1,8 MB»; one decimal under 10. The space before the unit does not
 * break. */
export function sizeText(bytes: number, locale: string): string {
  let value = bytes
  let i = 0
  while (value >= 1024 && i < UNITS.length - 1) {
    value /= 1024
    i++
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: UNITS[i],
    unitDisplay: 'short',
    maximumFractionDigits: value < 10 && i > 0 ? 1 : 0,
  })
    .format(value)
    .replace(/\s/g, ' ')
}

/** A speed factor: «4×», «0,5×». */
export function speedText(factor: number, locale: string, t: Translate): string {
  const value = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(factor)
  return t('speed.factor', { value })
}
