import { BannerTone } from './variants'

// The stack's order (Kit `ed-banners`): at most two shown, the most serious on top and between
// equals the newest.
export const BANNER_STACK_MAX = 2

/** One notice of a stack: its key, its tone (how serious) and when it arrived (larger is newer). */
export interface BannerStackItem {
  key: string | number
  tone: BannerTone
  at: number
}

const SEVERITY: Record<BannerTone, number> = {
  [BannerTone.Danger]: 2,
  [BannerTone.Warning]: 1,
  [BannerTone.Neutral]: 0,
}

/** The notices in the stack's order (most serious, then newest), and how many stay hidden. */
export function stackBanners<T extends BannerStackItem>(
  items: readonly T[],
  all: boolean,
): { shown: T[]; hidden: number } {
  const sorted = [...items].sort((a, b) => SEVERITY[b.tone] - SEVERITY[a.tone] || b.at - a.at)
  const shown = all ? sorted : sorted.slice(0, BANNER_STACK_MAX)
  return { shown, hidden: sorted.length - shown.length }
}
