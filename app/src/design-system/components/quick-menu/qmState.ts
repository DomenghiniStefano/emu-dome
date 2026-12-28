import type { InjectionKey, Ref } from 'vue'

/** Where the quick menu's body has more out of sight (bundle-aggiunte `is-more`, `is-more-up`). */
export type QmMore = 'none' | 'below' | 'above' | 'both'

/** What the quick menu's parts share (Ridisegno 2 · 10): the body writes its scroll, the top
 * draws its line, the base its cue. */
export interface QmState {
  sheet: Ref<boolean>
  expanded: Ref<boolean>
  more: Ref<QmMore>
  /** The body has been scrolled away from its start: the line under the top. */
  scrolled: Ref<boolean>
  /** The body has been seen to its end once: the cue goes. */
  seen: Ref<boolean>
  /** The cue's press: the sheet grows, else the body scrolls to its end. */
  reveal: () => void
  /** Set by the body: scrolls it to its end. */
  toEnd: Ref<() => void>
}

export const QM_STATE: InjectionKey<QmState> = Symbol('qm-state')

/** The body's state from its scroll: what is out of sight, whether it moved, whether its end was
 * reached (2 px of slack for a fractional scroll). */
export function scrollState(el: {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
}): { more: QmMore; scrolled: boolean; atEnd: boolean } {
  const below = el.scrollTop + el.clientHeight < el.scrollHeight - 2
  const above = el.scrollTop > 2
  const more: QmMore = below && above ? 'both' : below ? 'below' : above ? 'above' : 'none'
  return { more, scrolled: above, atEnd: !below }
}
