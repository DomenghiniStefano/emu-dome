import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Banner» (DS v2): a message that stays in the page until the situation changes or the user
// closes it. Only for persistent states: a success is never a Banner (it is a Snackbar). The
// state's container as ground (neutral: `surface`), the card's radius, no edge, the card's
// padding. Its Medium buttons take the overlay's ink veil (`data-surface`, lib/surface.ts); a
// status card's keep `tonal` (frame a10-003).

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
  'flex gap-3 rounded-(--d-r-card) p-(--d-card-pad) font-sans text-ink',
  {
    variants: {
      tone: {
        [BannerTone.Neutral]: 'bg-surface',
        [BannerTone.Warning]: 'bg-warning-container',
        [BannerTone.Danger]: 'bg-danger-container',
      },
      layout: {
        [BannerLayout.Block]: 'items-start',
        // Ridisegno 2 · 02: the icon on the title's line here too (bundle.css 2250-2251).
        [BannerLayout.Inline]: 'items-start',
        [BannerLayout.Status]: 'items-start',
      },
    },
    defaultVariants: { tone: BannerTone.Neutral, layout: BannerLayout.Block },
  },
)
export type BannerVariants = VariantProps<typeof bannerVariants>

// The icon sits on the title's first line: as tall as `heading`'s line.
export const bannerIconVariants = cva('grid h-(--d-heading-lh) flex-none place-items-center', {
  variants: {
    tone: {
      [BannerTone.Neutral]: 'text-ink-muted',
      [BannerTone.Warning]: 'text-warning',
      [BannerTone.Danger]: 'text-danger',
    },
  },
  defaultVariants: { tone: BannerTone.Neutral },
})
export const BANNER_ICON = 'icon size-(--d-icon-solo)'

export const bannerBodyVariants = cva('min-w-0 flex-1', {
  variants: {
    layout: {
      [BannerLayout.Block]: 'flex flex-col gap-0.5',
      // Ridisegno 2 · 02 (`ed-banner--inline`, bundle.css 2252-2257): on the desktop and in TV the
      // title and the actions share the first line, the text under them; on the phone a column.
      [BannerLayout.Inline]:
        'flex flex-row flex-wrap items-center gap-x-4 gap-y-2 touch:flex-col touch:items-stretch touch:gap-0.5',
      [BannerLayout.Status]:
        'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-8 gap-y-4 touch:flex touch:flex-col touch:items-stretch touch:gap-4',
    },
  },
  defaultVariants: { layout: BannerLayout.Block },
})

export const BANNER_TITLE = 'm-0 text-(length:--d-heading-fs) leading-(--d-heading-lh) font-medium'
export const BANNER_TEXT =
  'm-0 text-(length:--d-body-fs) leading-(--d-body-lh) font-normal tv:font-book text-ink'
/** A status card's line under its title, as a card's description. */
export const BANNER_META =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal tv:font-medium text-ink-muted'
export const BANNER_TITLES = 'flex min-w-0 flex-col gap-1'
export const BANNER_MAIN = 'flex min-w-0 flex-col gap-4'
export const BANNER_METER = 'max-w-meter touch:max-w-none'

// The actions: small buttons, a Medium alone or a High and a Low; a Low first in the row moves out
// by its own padding, so its word lines up with the text above.
export const bannerActionsVariants = cva(
  'flex flex-wrap gap-2 [&>[data-emphasis=low]:first-child]:-ml-(--d-pad-x-sm)',
  {
    variants: {
      layout: {
        [BannerLayout.Block]: 'mt-2',
        [BannerLayout.Inline]: 'order-2 ml-auto flex-nowrap touch:order-none touch:mt-2 touch:ml-0',
        [BannerLayout.Status]: 'flex-nowrap touch:flex-col',
      },
    },
    defaultVariants: { layout: BannerLayout.Block },
  },
)

/** Ridisegno 2 · 02: the close button (`ed-banner__close`, bundle.css 2318-2326): an IconButton 36
 * with its icon 20 on the desktop, 44 and 22 on the phone, the control's size in TV, at `ink`,
 * centred on the title's line and pulled into the padding's corner (utilities.css `banner-close`:
 * its icon's size). */
export const BANNER_CLOSE =
  'h-(--d-banner-close) flex-none self-start text-ink mt-(--d-banner-close-mt) -mr-(--d-banner-close-mr) -ml-(--d-banner-close-ml) banner-close tv:text-ink'
/** Ridisegno 2 · 02: inline, the title takes the line's room, the text goes under it. */
export const BANNER_TITLE_INLINE = 'min-w-0 flex-auto touch:flex-none'
export const BANNER_TEXT_INLINE = 'order-3 basis-full touch:order-none'
/** Ridisegno 2 · 02: the foot (`ed-banner__foot`, bundle.css 2193-2196): a line after the actions
 * («Account Google collegato · Esci»), its parts 4 and 12 apart, spread on the phone; a Low last
 * moves out by half its padding. */
export const BANNER_FOOT =
  'm-0 flex min-w-0 flex-wrap items-center justify-start gap-x-3 gap-y-1 text-(length:--d-body-fs) leading-(--d-body-lh) touch:justify-between [&>[data-emphasis=low]:last-child]:-mr-(--d-banner-foot-pull)'

// The stack (`ed-banners`): at most two shown, the most serious on top and between equals the
// newest; from the third a Low row «N altri avvisi».
export const BANNER_STACK = 'flex flex-col gap-2'
/** The page's live region for its banners (banner.ts), for a screen reader only. */
export const BANNER_LIVE = 'sr-only'
export const BANNER_STACK_MORE = 'self-start -mt-1'
