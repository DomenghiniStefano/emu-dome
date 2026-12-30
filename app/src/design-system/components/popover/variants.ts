import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Popover» (DS v2, v2.1): a small panel beside its button that leaves the page in view (sort
// and filter the library, the notifications). Opaque `surface-sheet`, radius 16 (TV 20), no edge,
// the floating shadow, `container-xs` wide, as tall as its content: the body scrolls past
// `container-xs`, the head and the foot stay. On the desktop only: on the phone and in TV the same
// content goes into a Dialog (Popover does it).
export const popoverVariants = cva(
  'z-menu flex w-xs max-w-full flex-col rounded-lg bg-surface-sheet font-sans text-ink shadow-float tv:rounded-xl',
  {
    variants: {
      // The whole useful width on the phone (`ed-popover--full`): the container the screen places
      // inside the margins 16 (the screens editor), instead of the fixed width.
      full: { true: 'touch:w-full touch:max-w-none touch:shadow-lg', false: '' },
      // Ridisegno 29: `container-lg` 512 wide, for a body the 320 cannot hold (the game toolbar's
      // panels: the quick menu's row of five slots, its three speeds with their factors). The
      // base's `w-xs` goes through `cn()`.
      wide: { true: 'w-lg', false: '' },
      // Ridisegno 2 · 02: the notifications (`ed-popover--notices`, bundle.css 3549): 400 wide, up to
      // 600 tall; its body takes the rest and scrolls (POPOVER_BODY_NOTICES). The width by its
      // variable, which `cn()` knows as a width over the base's `w-xs` (it does not learn the
      // `container` names).
      notices: { true: 'w-(--container-notices) max-h-notices-max', false: '' },
    },
    defaultVariants: { full: false, wide: false, notices: false },
  },
)
export type PopoverVariants = VariantProps<typeof popoverVariants>

export const POPOVER_HEAD = 'flex items-center justify-between gap-3 px-4 pt-3 pb-2'
export const POPOVER_TITLE = 'm-0 text-(length:--d-heading-fs) leading-(--d-heading-lh) font-medium'
/** The body: one side padding for everything in it, a List's rows included (the List goes edge to
 * edge, list/variants.ts reads `data-slot="ed-popover__body"`). */
export const POPOVER_BODY = 'flex max-h-popover-body flex-col gap-1 overflow-auto px-4 pt-1 pb-3'
/** `stretch` (the screens editor): no height of its own, the rest of the panel's, scrolling. */
export const POPOVER_BODY_STRETCH = 'max-h-none min-h-0 flex-1'
/** Ridisegno 2 · 02 (bundle.css 3550-3556, DS.md §4 «Popover»): the notifications' head, 12 · 8 · 8 ·
 * 16, its actions (`ed-popover__acts`: check-check «Segna tutte come lette» and «…») 4 apart; its body takes
 * the rest of the panel, 8 between parts, 16 at the end, fading out over its last 24; no foot. */
export const POPOVER_HEAD_NOTICES = 'pt-3 pr-2 pb-2 pl-4'
export const POPOVER_ACTS = 'flex items-center gap-1'
export const POPOVER_BODY_NOTICES =
  'max-h-none min-h-0 flex-1 gap-2 pb-4 fade-end notices-body *:flex-none'

/** The foot, after a line: one Low action, in line with the text. */
export const POPOVER_FOOT = 'flex items-center gap-2 border-t border-outline-variant px-4 py-2'
export const POPOVER_FOOT_ACTION = '-ml-(--d-pad-x-sm)'

/** A group's label in a Popover's or a Dialog's body (`ed-group-label`, `overline` = `subhead`): 8
 * above it, none as the first of a box; a group without a box (`contents`, the phone's «Ordina e
 * filtra») is not one, so its label keeps the 8. */
export const GROUP_LABEL =
  'm-0 mt-2 text-(length:--d-overline-fs) leading-(--d-overline-lh) font-medium text-ink-muted [:not(.contents)>&]:first:mt-0'

/** The panel under its button, 4 away, kept 8 from a window edge. */
export const POPOVER_GAP = '--spacing-1'
export const POPOVER_EDGE = '--spacing-2'
export const POPOVER_ANCHOR = 'contents'
