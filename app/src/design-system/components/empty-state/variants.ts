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
      // DS.md §4 (AD R17): one scale and one place, 48 below the bar above; a whole empty page stays
      // centred (Page).
      [EmptyStateShape.Compact]: 'justify-start gap-2 px-4 pt-12 pb-6',
    },
  },
  defaultVariants: { shape: EmptyStateShape.Page },
})
export type EmptyStateVariants = VariantProps<typeof emptyStateVariants>

// The icon in a tonal square of 48 · 56 · 80.
export const EMPTY_ICON_TILE =
  'grid size-(--d-tile) place-items-center rounded-sm bg-tonal text-ink-muted'
export const EMPTY_ICON = 'icon size-(--d-icon-solo)'
export const EMPTY_TITLE =
  'mt-1 mb-0 text-(length:--d-heading-fs) leading-(--d-heading-lh) font-medium'
export const EMPTY_TEXT =
  'm-0 max-w-text-short text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-ink-muted'
// Compact (DS.md §4, AD R17): title 18/600 and text 14 whatever the density, TV at its own sizes.
export const EMPTY_TITLE_COMPACT =
  'm-0 text-heading font-semibold tv:text-heading-tv tv:font-semibold'
export const EMPTY_TEXT_COMPACT =
  'm-0 max-w-text-short text-body text-ink-muted tv:text-(length:--d-body-fs) tv:leading-(--d-body-lh)'
// Under an illustration the title keeps no margin of its own; in the compact shape the
// illustration keeps 4 below it.
export const EMPTY_TITLE_AFTER_ILLO = 'mt-0'
export const EMPTY_ILLO_COMPACT = 'mb-1'
// `ed-empty__list`: a full-width list inside the empty state (a02-012, the games on Drive).
export const EMPTY_LIST = 'mt-3 self-stretch text-start'
export const EMPTY_LIST_THEN_ACTIONS = 'mt-1'
// The package's own classes on the root: illo.css sizes and quiets the illustration by them.
export const ED_EMPTY = 'ed-empty'
export const ED_EMPTY_COMPACT = 'ed-empty--compact'
export const ED_EMPTY_DROP = 'is-drop'

/** The 10 illustrated scenes (DS.md §4 «EmptyState», illustrazioni/ILLUSTRAZIONI.md). */
export const IlloScene = {
  Library: 'library',
  Cloud: 'cloud',
  Drop: 'drop',
  Filters: 'filters',
  Saves: 'saves',
  Cheats: 'cheats',
  Controller: 'controller',
  Search: 'search',
  Notifications: 'notifications',
  Settings: 'settings',
} as const
export type IlloScene = (typeof IlloScene)[keyof typeof IlloScene]

/** The illustration's sizes besides its own (176 · 168 · 264; 120 · 112 · 176 in the compact
 * shape): `sm` 96 (TV 144), quiet; `lg` the full size inside the compact shape; `xl` 256 · 232
 * when it is the page's only content. */
export const IlloSize = { Small: 'sm', Large: 'lg', Xl: 'xl' } as const
export type IlloSize = (typeof IlloSize)[keyof typeof IlloSize]

export function illoClass(scene: IlloScene, size?: IlloSize, still?: boolean): string[] {
  const out = ['ed-illo', `ed-illo--${scene}`, 'is-live']
  if (size) out.push(`ed-illo--${size}`)
  if (still) out.push('is-still')
  return out
}

export const EMPTY_ACTIONS = 'mt-2 flex flex-wrap justify-center gap-2'
export const EMPTY_FOOT =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
