import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «EmptyState»: what an area shows before it has any content (the library with no games, no
// saves, a search with no results). It says what is going on and what to do.
export const EmptyStateShape = {
  // A whole section: icon, title, text, at most two actions, an optional line at the bottom.
  Page: 'page',
  // Where something can be dropped (games, saves): a thin dashed `outline` edge, `ink` while a
  // drag is over it (`dropping`).
  Framed: 'framed',
  // Inside a list or a card (a search with no results): title and text only.
  Compact: 'compact',
} as const
export type EmptyStateShape = (typeof EmptyStateShape)[keyof typeof EmptyStateShape]

export const emptyStateVariants = cva('flex flex-col items-center text-center font-sans text-ink', {
  variants: {
    shape: {
      [EmptyStateShape.Page]: 'gap-3 px-6 py-12',
      [EmptyStateShape.Framed]:
        'gap-3 rounded-sm border border-dashed border-outline px-6 py-12 data-dropping:border-ink data-dropping:bg-tonal',
      [EmptyStateShape.Compact]: 'gap-1 px-4 py-6',
    },
  },
  defaultVariants: { shape: EmptyStateShape.Page },
})
export type EmptyStateVariants = VariantProps<typeof emptyStateVariants>

// The icon in a tonal square of 48 · 56 · 80.
export const EMPTY_ICON_TILE =
  'grid size-tile place-items-center rounded-sm bg-tonal text-ink-muted touch:size-tile-touch tv:size-tile-tv'
export const EMPTY_ICON = 'icon size-icon touch:size-icon-lg tv:size-icon-xl'
export const EMPTY_TITLE = 'mt-1 mb-0 text-heading touch:text-heading-touch tv:text-heading-tv'
export const EMPTY_TEXT =
  'm-0 max-w-text-short text-body font-normal text-ink-muted touch:text-body-touch tv:text-body-tv'
export const EMPTY_ACTIONS = 'mt-2 flex flex-wrap justify-center gap-2'
export const EMPTY_FOOT =
  'm-0 text-caption font-normal text-ink-muted touch:text-caption-touch tv:text-caption-tv'
