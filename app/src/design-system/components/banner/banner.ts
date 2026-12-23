import { BANNER_LIVE, BannerTone } from './variants'

// A Banner comes and goes with a `v-if`: a `role="status"` on itself would arrive with its text,
// and a live region inserted with its content is not read. So the page has one region, always
// there (made when the design system loads), and each shown Banner keeps one line in it: its line
// added when it appears or its words change (read), removed when it goes (#461).
// Limit: the region is a child of <body>, and a modal Dialog (Reka) hides the rest of <body> from
// screen readers while it is open: no Banner is read then, inside the Dialog or behind it.
let live: HTMLElement | null = null
/** The banners' live region, made again if something took it out of the page (a test's cleanup). */
export function bannerRegion(): HTMLElement {
  if (live?.isConnected) return live
  live = document.createElement('div')
  live.setAttribute('role', 'status')
  // Only the line added is read: `status` is atomic, which would read every banner again.
  live.setAttribute('aria-atomic', 'false')
  live.setAttribute('aria-relevant', 'additions')
  live.dataset.slot = 'ed-banners__live'
  live.className = BANNER_LIVE
  document.body.append(live)
  return live
}
if (typeof document !== 'undefined' && document.body) bannerRegion()

/** Says `text` in the banners' live region, in place of `before` (the same Banner's last line,
 * removed); the new line, to give back next time or to remove when the Banner goes. */
export function bannerSay(text: string, before?: HTMLElement): HTMLElement {
  const line = document.createElement('p')
  line.textContent = text
  bannerRegion().append(line)
  before?.remove()
  return line
}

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
