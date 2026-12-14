import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Banner» (DS v2): a message that stays in the page until the situation changes or the user
// closes it. Only for persistent states: a success is never a Banner (it is a Snackbar). The
// state's container as ground (neutral: `surface`), the card's radius, no edge, the card's
// padding. Its Medium buttons take the overlay's ink veil (`data-surface`, lib/surface.ts).

// The tone, each with its icon (the colour alone is not enough).
export const BannerTone = {
  // Information, a confirmation with «Annulla», a service that is fine: `info`.
  Neutral: 'neutral',
  // Something is wrong but one can go on: `triangle-alert`.
  Warning: 'warning',
  // Something did not work and an action is needed: `circle-x`.
  Danger: 'danger',
} as const
export type BannerTone = (typeof BannerTone)[keyof typeof BannerTone]

// How its parts are laid out.
export const BannerLayout = {
  // Icon, title, text, at most two actions under them.
  Block: 'block',
  // One line when the title is enough (`ed-banner--inline`): the actions at its end.
  Inline: 'inline',
  // A service's status card (`ed-banner--status`, the Cloud's): the title with its line («Ultima
  // sincronizzazione»), a meter, and the actions. On the phone all in a column, the actions full
  // width at the bottom (the caller's `block` buttons); on the desktop and in TV the actions on
  // the right, centred in height.
  Status: 'status',
} as const
export type BannerLayout = (typeof BannerLayout)[keyof typeof BannerLayout]

export const bannerVariants = cva(
  'flex gap-3 rounded-lg p-4 font-sans text-ink touch:rounded-xl tv:rounded-2xl tv:p-8',
  {
    variants: {
      tone: {
        [BannerTone.Neutral]: 'bg-surface',
        [BannerTone.Warning]: 'bg-warning-container',
        [BannerTone.Danger]: 'bg-danger-container',
      },
      layout: {
        [BannerLayout.Block]: 'items-start',
        [BannerLayout.Inline]: 'items-center',
        [BannerLayout.Status]: 'items-start',
      },
    },
    defaultVariants: { tone: BannerTone.Neutral, layout: BannerLayout.Block },
  },
)
export type BannerVariants = VariantProps<typeof bannerVariants>

// The icon sits on the title's first line: as tall as `heading`'s line.
export const bannerIconVariants = cva(
  'grid h-(--text-heading--line-height) flex-none place-items-center touch:h-(--text-heading-touch--line-height) tv:h-(--text-heading-tv--line-height)',
  {
    variants: {
      tone: {
        [BannerTone.Neutral]: 'text-ink-muted',
        [BannerTone.Warning]: 'text-warning',
        [BannerTone.Danger]: 'text-danger',
      },
    },
    defaultVariants: { tone: BannerTone.Neutral },
  },
)
export const BANNER_ICON = 'icon size-icon touch:size-icon-lg tv:size-icon-xl'

export const bannerBodyVariants = cva('min-w-0 flex-1', {
  variants: {
    layout: {
      [BannerLayout.Block]: 'flex flex-col gap-0.5',
      [BannerLayout.Inline]: 'flex flex-row flex-wrap items-baseline gap-2',
      [BannerLayout.Status]:
        'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-8 gap-y-4 touch:flex touch:flex-col touch:items-stretch touch:gap-4',
    },
  },
  defaultVariants: { layout: BannerLayout.Block },
})

export const BANNER_TITLE = 'm-0 text-heading touch:text-heading-touch tv:text-heading-tv'
export const BANNER_TEXT =
  'm-0 text-body font-normal text-ink touch:text-body-touch tv:text-body-tv'
/** A status card's line under its title, as a card's description. */
export const BANNER_META =
  'm-0 text-caption font-normal text-ink-muted touch:text-caption-touch tv:text-caption-tv'
export const BANNER_TITLES = 'flex min-w-0 flex-col gap-1'
export const BANNER_MAIN = 'flex min-w-0 flex-col gap-4'
export const BANNER_METER = 'max-w-meter touch:max-w-none'

// The actions: small buttons, a Medium alone or a High and a Low; a Low first in the row moves out
// by its own padding, so its word lines up with the text above.
export const bannerActionsVariants = cva(
  'flex flex-wrap gap-2 [&>[data-emphasis=low]:first-child]:-ml-3 touch:[&>[data-emphasis=low]:first-child]:-ml-4 tv:[&>[data-emphasis=low]:first-child]:-ml-6',
  {
    variants: {
      layout: {
        [BannerLayout.Block]: 'mt-2',
        [BannerLayout.Inline]: 'ml-auto',
        [BannerLayout.Status]: 'flex-nowrap touch:flex-col',
      },
    },
    defaultVariants: { layout: BannerLayout.Block },
  },
)

/** The close button: pulled into the padding's corner. */
export const BANNER_CLOSE = '-mt-1 -mr-1'

// The stack (`ed-banners`): at most two shown, the most serious on top and between equals the
// newest; from the third a Low row «N altri avvisi».
export const BANNER_STACK = 'flex flex-col gap-2'
export const BANNER_STACK_MORE = 'self-start -mt-1'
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
