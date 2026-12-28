// The Dialog's actions (Kit «Dialog», «Toni e azioni», «Sul telefono, l'azione sicura sotto il
// pollice», «Focus»): which order they take, which one has the first focus.
import type { Component } from 'vue'
import { ButtonEmphasis, type ButtonTone } from '@/design-system/components/button'

/** One action of a Dialog's foot (at most two). */
export interface DialogAction {
  label: string
  icon?: Component
  emphasis: ButtonEmphasis
  tone?: ButtonTone
  /** It throws away or loses something (High·Danger «Elimina lo slot», «Chiudi senza salvare»):
   * on the phone it goes above the safe one, and the first focus goes to the safe one. */
  loses?: boolean
  /** Unavailable: why goes in the Dialog's `note`. */
  disabled?: boolean
  /** Ridisegno 26: what it started runs while the Dialog stays open (Button's `busy`). */
  busy?: boolean
  /** Ridisegno 23: the safe way out that takes the first focus over the body's controls, as a
   * safe one beside an action that loses something does (G04's «Decidi dopo», Kit «SaveConflict»:
   * the two «Tieni questa» in the body must not lean). */
  first?: boolean
  run: () => void
}

/**
 * The actions in the order the density draws them, written by the caller in the desktop's order
 * (the way out first, the High last: TV draws them so too). On the phone they are a column: with an
 * action that loses something the safe one goes last, under the thumb; otherwise the High first.
 * Also the DOM order, so the focus and a screen reader meet them so.
 */
export function orderActions<A extends DialogAction>(actions: readonly A[], sheet: boolean): A[] {
  if (!sheet) return [...actions]
  const first = actions.some(a => a.loses)
    ? (a: A) => !!a.loses
    : (a: A) => a.emphasis === ButtonEmphasis.High
  return [...actions.filter(first), ...actions.filter(a => !first(a))]
}

/** Ridisegno 2 · 02: the basic Dialog's actions (`ed-dialog--basic`), on every density: in a row
 * the confirmation last, as written; stacked, the confirmation on top (DS.md §4 «Dialog»). */
export function orderBasicActions<A extends DialogAction>(
  actions: readonly A[],
  stack: boolean,
): A[] {
  return stack ? [...actions].reverse() : [...actions]
}

/** Ridisegno 2 · 02: never a sheet over a sheet (DS.md §3): an action of a sheet (the «…» sheet's
 * «Elimina tutte…») that opens a confirmation closes its sheet first, and the confirmation opens
 * once the sheet is gone (its Dialog's `closed`, after the exit animation and the focus given
 * back). `handoff(close, next)` from the action; `closed` bound to the sheet's `@closed`. */
export function dialogHandoff() {
  let next: (() => void) | null = null
  return {
    handoff(close: () => void, then: () => void) {
      next = then
      close()
    },
    closed() {
      const then = next
      next = null
      then?.()
    },
  }
}

/** Why an action takes the first focus: the safe one beside an action that loses something (over
 * any choice in the body), the High (after a choice in the body), or the first available (after
 * the body's first control). Never an action that loses something beside a safe one, even an
 * unavailable one: then the Dialog's panel itself takes it. When every action loses something
 * (the save that failed on closing: «Chiudi senza salvare» is the only way out), the first one, as
 * the card draws it. */
export const InitialFocus = { Safe: 'safe', High: 'high', First: 'first' } as const
export type InitialFocus = (typeof InitialFocus)[keyof typeof InitialFocus]

/** The action that takes the first focus, and why; none when no available action is safe. */
export function initialAction<A extends DialogAction>(
  actions: readonly A[],
): { action: A; why: InitialFocus } | undefined {
  const live = actions.filter(a => !a.disabled && !a.loses)
  const safe = live.find(a => a.first) ?? (actions.some(a => a.loses) ? live[0] : undefined)
  if (safe) return { action: safe, why: InitialFocus.Safe }
  const high = live.find(a => a.emphasis === ButtonEmphasis.High)
  if (high) return { action: high, why: InitialFocus.High }
  if (live[0]) return { action: live[0], why: InitialFocus.First }
  const only = actions.every(a => a.loses) ? actions.find(a => !a.disabled) : undefined
  return only ? { action: only, why: InitialFocus.First } : undefined
}
