import type { DomiAction, DomiExpression } from './variants'

export interface DomiLook {
  /** Up to three actions in a row: the first plays, then the second, then the last. */
  action?: DomiAction
  then?: DomiAction
  last?: DomiAction
  expression?: DomiExpression
  /** The typical pose of the last action, nothing moving (also under «Riduci le animazioni»). */
  still?: boolean
  /** Without the console's mark (the cross and the two keys) on the front. */
  plain?: boolean
}

/** The root's classes, as the package writes them: `ed-domi ed-domi--rise ed-domi--then-wave
 * ed-domi--last-idle is-joy is-still`. */
export function domiClass(look: DomiLook): string[] {
  const out = ['ed-domi']
  if (look.action) out.push(`ed-domi--${look.action}`)
  if (look.then) out.push(`ed-domi--then-${look.then}`)
  if (look.last) out.push(`ed-domi--last-${look.last}`)
  if (look.plain) out.push('ed-domi--plain')
  if (look.expression) out.push(`is-${look.expression}`)
  if (look.still) out.push('is-still')
  return out
}
