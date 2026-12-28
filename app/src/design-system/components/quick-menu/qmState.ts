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
  /** The level shown has been seen to its end once: the cue goes (reset by each level's body). */
  seen: Ref<boolean>
  /** The cue's press: the sheet grows, and the body scrolls to its end. */
  reveal: () => void
  /** Set by the body: scrolls it to its end. */
  toEnd: Ref<() => void>
  /** Set by the body: scrolls it to its start (a slot just saved climbs there). */
  toStart: Ref<() => void>
}

/** How far from an edge still counts as at it. */
export const EDGE_PX = 8

export const QM_STATE: InjectionKey<QmState> = Symbol('qm-state')

/** The body's state from its scroll: what is out of sight, whether it moved, whether its end was
 * reached (DS.md «QuickMenu»: 8 px of slack, so a body that nearly fits shows no cue). */
export function scrollState(el: {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
}): { more: QmMore; scrolled: boolean; atEnd: boolean } {
  const below = el.scrollTop + el.clientHeight < el.scrollHeight - EDGE_PX
  const above = el.scrollTop > EDGE_PX
  const more: QmMore = below && above ? 'both' : below ? 'below' : above ? 'above' : 'none'
  return { more, scrolled: above, atEnd: !below }
}
