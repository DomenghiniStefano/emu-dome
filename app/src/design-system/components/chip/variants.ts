// Ridisegno 2 · 03 (`ed-chiprow`, DS.md «Chip»): the row that holds the chips, their actions
// outside it («Ordina e filtra» goes in the block's head); the chips take the room left.
export const CHIP_ROW = 'flex min-w-0 items-center gap-2'

// A row of Chips (bundle.css `.ed-chips`, B6 «ChipRow»): 8 apart, never two lines, at every density
// it scrolls sideways only, fading 24 at an edge only where it goes on (`chip-fade`); 6 inside above
// and below (8 in TV) so a ring or a press is not cut, given back outside.
export const CHIPS =
  'flex min-w-0 flex-1 flex-nowrap gap-2 chip-fade -my-(--d-chips-pad) py-(--d-chips-pad)'

// A Chip: a rectangle at radius 8 (TV 16), 28 · 36 · 56 tall, `tonal`, the label's text in `ink`;
// the hover veil under the pointer and while pressed (not when on); a press gives `scale-press` in
// 100, the colours in `--dur-1` (`transition-choice`). On (`aria-pressed`): the `selected` veil with
// the tick in `selected-mark` (`accent-text`), never colour alone. Unavailable: `aria-disabled` at
// `opacity-disabled`. The touch on `--d-target` at every density (`ed-hit`).
export const CHIP =
  'group/chip inline-flex h-(--d-chip-h) flex-none cursor-pointer items-center gap-(--d-gap) rounded-(--d-r-chip) border-0 bg-tonal px-(--d-pad-x-sm) font-sans text-(length:--d-label-fs) leading-(--d-label-lh) font-medium whitespace-nowrap text-ink ed-hit motion-ok:transition-choice motion-ok:not-aria-disabled:active:scale-(--scale-press) not-aria-disabled:not-aria-pressed:pointer-hover:bg-tonal-hover not-aria-disabled:not-aria-pressed:active:bg-tonal-hover aria-pressed:bg-selected aria-pressed:text-on-selected aria-disabled:cursor-not-allowed aria-disabled:opacity-disabled'

export const CHIP_TICK = 'icon size-(--d-icon) text-selected-mark'

// The optional count after the name: `ink-muted`, weight 400; on a chosen chip its text's colour,
// a little fainter.
export const CHIP_COUNT =
  'font-normal text-ink-muted tabular-nums group-aria-pressed/chip:text-inherit group-aria-pressed/chip:opacity-count'
