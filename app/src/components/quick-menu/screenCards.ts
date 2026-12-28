// G09 «Schermi e immagine»: a two-screen game's layout card, ‹ value › through its cycle (the
// other rows are SettingRows, ScreensGamePage.vue).
import type { ScreenLayoutId, ScreenStatus, SettingRow } from '@/emu'
import type { MessageKey } from '@/i18n/typed'
import { msg } from '@/lib/settingsModel'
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
