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

/** Why an action takes the first focus: the safe one beside an action that loses something (over
 * any choice in the body), else the High, else the first available. */
export const InitialFocus = { Safe: 'safe', Action: 'action' } as const
export type InitialFocus = (typeof InitialFocus)[keyof typeof InitialFocus]

/** The action that takes the first focus, and why; none when every action is unavailable. */
export function initialAction<A extends DialogAction>(
  actions: readonly A[],
): { action: A; why: InitialFocus } | undefined {
  const live = actions.filter(a => !a.disabled)
  if (actions.some(a => a.loses)) {
    const safe = live.find(a => !a.loses)
    if (safe) return { action: safe, why: InitialFocus.Safe }
  }
  const action = live.find(a => a.emphasis === ButtonEmphasis.High) ?? live[0]
  return action ? { action, why: InitialFocus.Action } : undefined
}
