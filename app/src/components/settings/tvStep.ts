// Settings in TV mode (#30, Ridisegno 24): ◀ ▶ on a row change its value in place, one per press.
// The Kit's SettingRow steps the radios itself (a Segmented, the accent circles, choice cards) and a
// Slider steps by itself (nav.ts); this is the rest, which the host's section takes (`own`): a
// switch flips, a short list (a Select of at most MAX_IN_PLACE options that does not grow at run
// time) goes to the option before or after, round the ends. Pure: from the schema's kinds.
import type { ConsoleId, SettingEntry, SettingValue } from '@/emu'
import { optionNotYet } from '@/lib/settingsModel'
import { offeredOptions, optionUnavailable } from './settingRowModel'

/** A list with more options than this keeps its popup list: ◀ ▶ do not run along it. */
export const MAX_IN_PLACE = 5

/** One option as the steps see it. */
export interface StepOption {
  id: string
  /** Shown, not pickable yet. */
  notYet: boolean
}

/**
 * The option ◀ (`-1`) or ▶ (`1`) picks from `current`, round the ends, skipping those not
 * pickable yet; null when no other option can be picked. From a value not among the options
 * (none chosen), ▶ picks the first pickable one and ◀ the last.
 */
export function stepOption(options: StepOption[], current: string, dir: -1 | 1): string | null {
  const n = options.length
  if (n === 0) return null
  const at = options.findIndex(o => o.id === current)
  const start = at < 0 ? (dir === 1 ? -1 : n) : at
  for (let i = 1; i <= n; i++) {
    const o = options[(((start + dir * i) % n) + n) % n]
    if (!o) continue
    if (o.id === current) return null
    if (!o.notYet) return o.id
  }
  return null
}

/**
 * Whether ◀ ▶ change `entry`'s value in place in TV (the keys' bar says «Cambia» only there): a
 * switch, a slider, the colour circles, a Segmented or marks (the row steps its radios), a short
 * list (`tvStep`). Elsewhere (choice cards, presets, buttons, files, long lists) they only move.
 */
export function stepsInPlace(entry: SettingEntry): boolean {
  const kind = entry.kind
  switch (kind.type) {
    case 'toggle':
    case 'slider':
    case 'colour':
      return true
    case 'choice':
      if (kind.style === 'segments' || kind.style === 'marks') return true
      return (
        kind.style === 'list' && !kind.moreAtRuntime && offeredOptions(entry).length <= MAX_IN_PLACE
      )
    case 'multi':
    case 'file':
    case 'folders':
    case 'text':
    case 'action':
    case 'apply':
    case 'bindings':
    case 'screenLayout':
    case 'touchLayout':
    case 'touchScreens':
    case 'keyTable':
    case 'dateTime':
      return false
  }
}

/** The value a toggle switches to. */
export const toggled = (value: SettingValue | null): boolean => value !== true

/** The value ◀ ▶ give a row the host steps (a switch, a short list), or null: the key goes on.
 * An option not wired yet, or one `console`'s games cannot use, is skipped: the list shows it
 * disabled. */
export function tvStep(
  entry: SettingEntry,
  value: SettingValue | null,
  dir: -1 | 1,
  console: ConsoleId | null = null,
) {
  const kind = entry.kind
  if (kind.type === 'toggle') return toggled(value)
  if (kind.type !== 'choice' || kind.style !== 'list' || kind.moreAtRuntime) return null
  const options = offeredOptions(entry)
  if (options.length > MAX_IN_PLACE) return null
  return stepOption(
    options.map(id => ({
      id,
      notYet: optionNotYet(entry, id) || optionUnavailable(entry, id, console),
    })),
    String(value ?? ''),
    dir,
  )
}
