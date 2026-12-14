// A row of Chips (bundle.css `.ed-chips`): 8 apart; it wraps on the desktop and in TV, and on the
// phone scrolls sideways, fading out on its right edge.
export const CHIPS =
  'flex flex-wrap gap-2 touch:flex-nowrap touch:overflow-x-auto touch:mask-fade-end'

// A Chip: a rectangle at radius 8 (TV 16), 28 · 36 · 56 tall, `tonal`, the label's text in `ink`;
// the hover veil under the pointer and while pressed (not when on); a press gives `scale-press`, in
// 150 ms like its fill (`transition-chip`, bundle.css `.ed-chip`). On (`aria-pressed`): the `selected` fill with the tick in
// `selected-mark`, never colour alone. Unavailable: `aria-disabled` at `opacity-disabled`. On the
// phone a target of 48.
export const CHIP =
  'group/chip relative inline-flex h-chip flex-none cursor-pointer items-center gap-1.5 rounded-sm border-0 bg-tonal px-3 font-sans text-label whitespace-nowrap text-ink touch-target motion-ok:transition-chip motion-ok:not-aria-disabled:active:scale-(--scale-press) not-aria-disabled:not-aria-pressed:pointer-hover:bg-tonal-hover not-aria-disabled:not-aria-pressed:active:bg-tonal-hover aria-pressed:bg-selected aria-pressed:text-on-selected aria-disabled:cursor-not-allowed aria-disabled:opacity-disabled touch:h-chip-touch touch:gap-2 touch:px-4 touch:text-label-touch tv:h-chip-tv tv:gap-3 tv:rounded-lg tv:px-6 tv:text-label-tv'

export const CHIP_TICK = 'icon size-icon-sm text-selected-mark touch:size-icon tv:size-icon-lg'

// The optional count after the name: `ink-muted`, weight 400; on a chosen chip its text's colour,
// a little fainter.
export const CHIP_COUNT =
  'font-normal text-ink-muted tabular-nums group-aria-pressed/chip:text-inherit group-aria-pressed/chip:opacity-count'
