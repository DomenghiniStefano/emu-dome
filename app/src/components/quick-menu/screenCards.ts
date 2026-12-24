// G09 «Schermi e immagine»: for a two-screen game the layout first, then one card per setting,
// ‹ value ›, then the video method.
import type {
  ScreenLayoutId,
  ScreenStatus,
  SettingEntry,
  SettingKey,
  SettingRow,
  SettingValue,
  VideoMode,
} from '@/emu'
import type { MessageKey } from '@/i18n/typed'
import { msg, optionNotYet } from '@/lib/settingsModel'
import { pathOption } from '@/lib/videoMode'
import type { Message } from '@/i18n/message'

/** The line under a card's value: where the value comes from. */
export interface SourceLine {
  key: MessageKey
  /** The level named inside the line («Come in …»), translated first. */
  level?: Message
}

export interface ScreenCard {
  key: string
  name: Message
  /** Null when the setting has no value to show. */
  value: Message | null
  sub: SourceLine
  /** A note after `sub` (never in its place): the change applies when the game opens again. */
  note?: MessageKey
  /** Changed «in prova»: the card is marked. */
  trial: boolean
  /** It cannot change here: no ‹ ›, `sub` says why (Kit QuickSetting `locked`). */
  locked: boolean
  /** ‹ and ›: null at the ends, or when the setting cannot change here. */
  prev: (() => void) | null
  next: (() => void) | null
}

/**
 * ‹ › step through `ids` from `current`; null at the ends. A current value not among `ids` (synced
 * from another device, an option left out here) steps into the list: › to the first, ‹ to the last.
 */
export function stepper(
  ids: string[],
  current: string,
  set: (id: string) => void,
): Pick<ScreenCard, 'prev' | 'next'> {
  const i = ids.indexOf(current)
  if (i < 0) {
    const first = ids[0]
    const last = ids[ids.length - 1]
    return {
      prev: last === undefined ? null : () => set(last),
      next: first === undefined ? null : () => set(first),
    }
  }
  return {
    prev: i > 0 ? () => set(ids[i - 1]!) : null,
    next: i < ids.length - 1 ? () => set(ids[i + 1]!) : null,
  }
}

/** Where a Session row's value comes from, as the card says it. */
export function sourceLine(row: SettingRow | undefined, consoleName: string): SourceLine {
  switch (row?.source) {
    // «In prova» is the card's own mark (`trial`), before this line.
    case 'session':
    case 'game':
      return { key: 'qm.source.game' }
    case 'console':
      return {
        key: 'settingsUi.sameAs',
        level: { key: 'settingsUi.scope.console', params: { console: consoleName } },
      }
    case 'global':
    case 'default':
    case undefined:
      return { key: 'settingsUi.sameAs', level: { key: 'settingsUi.scope.global' } }
  }
}

export interface SettingCardInput {
  entry: SettingEntry
  row: SettingRow | undefined
  value: SettingValue | null
  /**
   * Why the setting cannot change at the Session level (i18n key, `lockReason`), or null: a
   * locked card has no ‹ › and says why instead of where its value comes from (X05: the screen
   * effects need the Accelerated method).
   */
  reason: MessageKey | null
  /** Options not offered right now (`unavailableOptions`). */
  unavailable?: string[]
  /** A touch placement saved in C06 places the screens now (`ScreenStatus.phonePlacement`). */
  phonePlacement?: boolean
  consoleName: string
  /** An option id, or a slider's number. */
  set: (v: string | number) => void
}

/** The settings a touch placement makes moot: the screens go where it puts them, at their size
 * (`ScreenSession::layout`: `video.aspect` / `video.scale` do not apply to it). */
const PLACED_BY_PHONE: readonly SettingKey[] = ['video.scale', 'video.aspect']

/** The card of a setting the touch placement holds (#140): what is in force and why, as the
 * layout card says it (X05), no ‹ ›. */
function heldByPhone(key: string, name: Message): ScreenCard {
  return {
    key,
    name,
    value: { key: 'qm.layoutPhone.value' },
    sub: { key: 'qm.layoutPhone.where' },
    trial: false,
    locked: true,
    prev: null,
    next: null,
  }
}

/** The option that needs a file chosen in Settings first, and that file's setting. */
const NEEDS_FILE: Partial<Record<SettingKey, [option: string, file: SettingKey]>> = {
  'fx.fxpick': ['file', 'fx.fxfile'],
  'video.surround': ['image', 'video.surroundImg'],
}

/**
 * Options that need something chosen elsewhere first: «Effetto da file» only once a file was
 * chosen in Settings (`fx.fxfile`), «Immagine tua» once an image was (`video.surroundImg`).
 */
export function unavailableOptions(
  key: SettingKey,
  value: (key: SettingKey) => SettingValue | null,
): string[] {
  const needs = NEEDS_FILE[key]
  return needs && !value(needs[1]) ? [needs[0]] : []
}

/**
 * A lock's reason as the quick menu says it: the screen effects wait for the Accelerated method,
 * which sits on the same page (frame r06-g09-schermi-e-immagine-d), whether or not this device has
 * it (the method's own card says that).
 */
export function menuReason(reason: MessageKey): MessageKey {
  return reason === 'settingsUi.lockedNeedsNative' || reason === 'qm.noNative'
    ? 'qm.needsNative'
    : reason
}

/**
 * A slider's ‹ ›: one step down or up on the grid `min + k * step`, null at the ends. A value off
 * the grid (written elsewhere, an older build) goes to the grid's next point in the pressed
 * direction.
 */
function numberStepper(
  v: number,
  kind: { min: number; max: number; step: number },
  set: (v: number) => void,
): Pick<ScreenCard, 'prev' | 'next'> {
  const { min, max, step } = kind
  // How many steps above `min` `v` is; a hair off the grid (float error) counts as on it.
  const k = step > 0 ? (v - min) / step : 0
  const on = Math.abs(k - Math.round(k)) < 1e-6
  const down = min + (on ? Math.round(k) - 1 : Math.floor(k)) * step
  const up = min + (on ? Math.round(k) + 1 : Math.ceil(k)) * step
  return {
    prev: v > min ? () => set(Math.max(min, down)) : null,
    next: v < max ? () => set(Math.min(max, up)) : null,
  }
}

/** The card of a choice or a slider setting. */
export function settingCard(c: SettingCardInput): ScreenCard {
  if (c.phonePlacement && PLACED_BY_PHONE.includes(c.entry.key))
    return heldByPhone(c.entry.key, { key: msg.name(c.entry.key) })
  const kind = c.entry.kind
  const base = {
    key: c.entry.key,
    name: { key: msg.name(c.entry.key) },
    sub: c.reason ? { key: menuReason(c.reason) } : sourceLine(c.row, c.consoleName),
    trial: c.row?.source === 'session',
    locked: c.reason !== null,
  }
  const still = { prev: null, next: null }
  if (kind.type === 'slider') {
    const v = Number(c.value ?? kind.min)
    return {
      ...base,
      value: { key: `settingsUi.unit.${kind.unit}`, params: { v } },
      ...(c.reason ? still : numberStepper(v, kind, c.set)),
    }
  }
  const skip = [...c.entry.hiddenOptions, ...(c.unavailable ?? [])]
  // An option not ready yet (`video.surround`'s «Gioco sfocato») is not stepped to.
  const ids =
    kind.type === 'choice'
      ? kind.options.filter(id => !skip.includes(id) && !optionNotYet(c.entry, id))
      : []
  const current = String(c.value ?? '')
  return {
    ...base,
    value: current ? { key: msg.option(c.entry.key, current) } : null,
    ...(c.reason ? still : stepper(ids, current, c.set)),
  }
}

export interface LayoutCardInput {
  status: ScreenStatus
  /** `screens.cycle` at the Session level: changed here, the layout card is «in prova». */
  row: SettingRow | undefined
  consoleName: string
  set: (layout: ScreenLayoutId) => void
}

/**
 * «Disposizione degli schermi» (NDS, 3DS): ‹ › step through the cycle (`custom` only once one is
 * saved), from the layout shown; one shown from outside the cycle steps into it.
 */
export function layoutCard(c: LayoutCardInput): ScreenCard {
  const { layout, cycle } = c.status
  // The touch layout places the screens: Rust refuses a layout change, so nothing is offered (X05).
  if (c.status.phonePlacement) return heldByPhone('screens.layout', { key: 'qm.layout' })
  const ids = cycle.includes(layout) ? cycle : [layout, ...cycle]
  return {
    key: 'screens.layout',
    name: { key: 'qm.layout' },
    value: { key: msg.option('screens.cycle', layout) },
    sub: sourceLine(c.row, c.consoleName),
    trial: c.row?.source === 'session',
    locked: false,
    ...stepper(ids, layout, id => c.set(id as ScreenLayoutId)),
  }
}

/**
 * `screens.cycle` turned to start at `layout`, its order kept (L3 + R3 steps the same way):
 * the layout a game opens with is the cycle's first, so this is what the layout card keeps «in
 * prova» and saves.
 */
export function cycleStartingAt(cycle: string[], layout: string): string[] {
  const i = cycle.indexOf(layout)
  return i < 0 ? [layout, ...cycle] : [...cycle.slice(i), ...cycle.slice(0, i)]
}

export interface VideoPathInput {
  mode: VideoMode
  nativeAvailable: boolean
  phone: boolean
  /** TV: the missing method's line names the TV (frame r06-g09-schermi-e-immagine-t). */
  tv?: boolean
  set: (mode: VideoMode) => void
}

/** The video method (Accelerato / Compatibile): this device only, not a Session setting. */
export function videoPathCard(c: VideoPathInput): ScreenCard {
  const modes: VideoMode[] = c.nativeAvailable ? ['native', 'webview'] : ['webview']
  return {
    key: 'video.path',
    name: { key: 'settings.video.path.name' },
    value: {
      key: `settings.video.path.option.${pathOption(c.mode)}`,
    },
    sub: c.nativeAvailable
      ? { key: `settingsUi.onlyHere.${c.phone ? 'phone' : 'desktop'}` }
      : { key: `qm.nativeMissing.${c.tv ? 'tv' : c.phone ? 'phone' : 'desktop'}` },
    trial: false,
    // With one method only there is nothing to step (frame r06-g09-schermi-e-immagine-d).
    locked: !c.nativeAvailable,
    ...(c.nativeAvailable
      ? stepper(modes, c.mode, m => c.set(m as VideoMode))
      : { prev: null, next: null }),
  }
}
