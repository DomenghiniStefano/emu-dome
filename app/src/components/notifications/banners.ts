// X03's arriving notifications (#386, mockup A «notifica in arrivo»), pure: which notifications
// show as a banner. Only one that arrives while the app runs (never the list read at start, nor
// one already read), oldest first; at most two at once, the rest counted as «+N nel centro
// notifiche». A banner leaves when its time is up or its × is pressed (it stays in the list), or
// when its notification goes (removed, its matter settled).
import type { Notification } from '@/emu'

/** How long a banner stays in the shell (the bar under it counts it down). */
export const BANNER_MS = 6000
/** In game: one line, shorter. */
export const BANNER_GAME_MS = 3000
/** At most this many at once. */
export const BANNERS_SHOWN = 2

export interface BannerState {
  /** Every notification seen so far: never a banner again. */
  known: Set<number>
  /** The ones to show, oldest first. */
  queue: number[]
}

/**
 * The list changed (`state` null: the first list since the banners were mounted at `since`,
 * Unix ms: what is older is known, an unread one from after it is new).
 */
export function arrive(
  state: BannerState | null,
  list: readonly Notification[],
  since = 0,
): BannerState {
  const ids = new Set(list.map(n => n.id))
  if (!state) {
    const fresh = list.filter(n => !n.read && n.at >= since)
    return {
      known: ids,
      queue: fresh.map(n => n.id).reverse(),
    }
  }
  const fresh = list
    .filter(n => !state.known.has(n.id) && !n.read)
    .map(n => n.id)
    .reverse()
  return {
    known: new Set([...state.known, ...ids]),
    queue: [...state.queue.filter(id => ids.has(id)), ...fresh],
  }
}

export const dismiss = (state: BannerState, id: number): BannerState => ({
  ...state,
  queue: state.queue.filter(q => q !== id),
})

export function shownBanners(state: BannerState): { ids: number[]; more: number } {
  return {
    ids: state.queue.slice(0, BANNERS_SHOWN),
    more: Math.max(0, state.queue.length - BANNERS_SHOWN),
  }
}

export const bannerMs = (inGame: boolean) => (inGame ? BANNER_GAME_MS : BANNER_MS)
