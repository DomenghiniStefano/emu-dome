import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Snackbar» (DS v2, v2.1, v2.2; was Toast / ToastStack): the passing outcome of an action, one
// line on `surface-inverse` in `ink-inverse`, at most one action in `inverse-accent`, one at a
// time. Its host places it; the screen's shell picks the host's form.

// Where the host stands (`ed-snackbar-host--<form>`).
export const SnackbarHostForm = {
  // The phone: 8 over the section bar and the system's bar, margins 16, the whole width.
  Phone: 'phone',
  // The phone on its side: right of the section column (96 + 16), 12 over the system's bar, at
  // most 480.
  PhoneLand: 'phone-land',
  // The desktop: bottom centre of the page (right of the side bar), 24 from the edge, 344 to 480.
  Desk: 'desk',
  // Over the game: top centre (the touch controls are below), a pill on one line, 3 s.
  Game: 'game',
  // TV: bottom centre inside the safe area, over the ButtonBar; no action, never the focus.
  Tv: 'tv',
  // Ridisegno 2 · 10, the quick menu's outcomes (`ed-snackbar-host--base`, bundle.css 3104-3107):
  // inside the menu, 8 over its base, across it inside its padding; it hides the cue meanwhile.
  QuickMenu: 'qm',
  // The same outcomes over the menu's edge, in the game's free room (`ed-snackbar-host--above`,
  // bundle.css 2952-2954): above the sheet, beside the side panel; centred, up to 560.
  QuickMenuOver: 'qm-over',
} as const
export type SnackbarHostForm = (typeof SnackbarHostForm)[keyof typeof SnackbarHostForm]

export const snackbarHostVariants = cva(
  'pointer-events-none absolute z-toast flex justify-center',
  {
    variants: {
      form: {
        [SnackbarHostForm.Phone]: 'inset-x-4 bottom-(--d-snack-bottom)',
        [SnackbarHostForm.PhoneLand]:
          'right-4 bottom-(--d-snack-land-bottom) left-snackbar-land-left',
        [SnackbarHostForm.Desk]: 'right-0 bottom-6 left-nav-rail',
        [SnackbarHostForm.Game]: 'inset-x-4 top-4 snackbar-from-top',
        [SnackbarHostForm.Tv]: 'inset-x-layout-margin-tv bottom-snackbar-tv-bottom',
        [SnackbarHostForm.QuickMenu]: 'inset-x-(--qm-pad) bottom-full mb-(--qm-over-base)',
        [SnackbarHostForm.QuickMenuOver]:
          'inset-x-4 bottom-3 tv:inset-x-12 tv:bottom-layout-margin-y-tv',
      },
    },
    defaultVariants: { form: SnackbarHostForm.Desk },
  },
)

// The bar: 48 tall (TV 72, over the game 40), radius by density (12 · 16 · pill; over the game a
// pill), padding 4 and 16 before the text (TV 8 and 32), the same 16 after it without an action.
export const snackbarVariants = cva(
  'pointer-events-auto flex min-h-(--d-snack-h) w-full items-center gap-3 rounded-(--d-snack-r) bg-surface-inverse py-1 pr-1 pl-4 font-sans text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-ink-inverse shadow-snackbar tv:px-8 tv:py-2',
  {
    variants: {
      form: {
        [SnackbarHostForm.Phone]: '',
        [SnackbarHostForm.PhoneLand]: 'w-auto max-w-snackbar',
        // Ridisegno 2 · 02: up to 560 (bundle.css 2289).
        [SnackbarHostForm.Desk]: 'w-auto max-w-snackbar-wide min-w-snackbar-min',
        // In TV the Snackbar's own size stands (bundle.css 1724, after 1712).
        [SnackbarHostForm.Game]:
          'min-h-snackbar-game w-auto rounded-full py-0.5 text-(length:--text-body) leading-(--text-body--line-height) tv:min-h-(--d-snack-h) tv:py-2 tv:text-(length:--d-body-fs) tv:leading-(--d-body-lh)',
        [SnackbarHostForm.Tv]: 'w-auto',
        [SnackbarHostForm.QuickMenu]: '',
        [SnackbarHostForm.QuickMenuOver]:
          'w-auto max-w-snackbar-wide min-w-[min(var(--container-snackbar-min),100%)]',
      },
      action: { true: '', false: 'pr-4 tv:pr-8' },
    },
    defaultVariants: { form: SnackbarHostForm.Desk, action: false },
  },
)
export type SnackbarVariants = VariantProps<typeof snackbarVariants>

/** Ridisegno 2 · 02: its words wrap balanced (bundle.css 2290). */
export const SNACKBAR_TEXT = 'min-w-0 flex-1 tabular-nums text-balance'
/** The icon before the words: 20 by density, 16 on the desktop and over the game. */
export const snackbarIconVariants = cva(
  'mr-2 inline-grid flex-none place-items-center align-middle',
  {
    variants: {
      form: {
        [SnackbarHostForm.Phone]: 'size-(--d-icon)',
        [SnackbarHostForm.PhoneLand]: 'size-(--d-icon)',
        [SnackbarHostForm.Desk]: 'size-icon-sm',
        [SnackbarHostForm.Game]: 'size-icon-sm',
        [SnackbarHostForm.Tv]: 'size-(--d-icon)',
        [SnackbarHostForm.QuickMenu]: 'size-(--d-icon)',
        [SnackbarHostForm.QuickMenuOver]: 'size-(--d-icon)',
      },
    },
  },
)
/** The wheel of an outcome in progress turns once a second, still under «Riduci le animazioni». */
export const SNACKBAR_GLYPH = 'icon size-full'
export const SNACKBAR_BUSY = 'icon size-full motion-ok:animate-spin-snackbar'

// Its action (and an error's ×): a Low Button in `inverse-accent` with no fill, 40 tall (on the
// desktop and over the game 32), 14 at its sides.
export const snackbarActionVariants = cva(
  'bg-transparent px-snackbar-action-x text-inverse-accent',
  {
    variants: {
      form: {
        [SnackbarHostForm.Phone]: 'h-snackbar-action',
        [SnackbarHostForm.PhoneLand]: 'h-snackbar-action',
        [SnackbarHostForm.Desk]: 'h-snackbar-action-desk',
        [SnackbarHostForm.Game]: 'h-snackbar-action-desk',
        [SnackbarHostForm.Tv]: '',
        [SnackbarHostForm.QuickMenu]: 'h-snackbar-action',
        [SnackbarHostForm.QuickMenuOver]: 'h-snackbar-action',
      },
    },
  },
)
/** An error's × in the text's colour, in TV too (a Low icon alone takes `tv:text-ink` there, the
 * light ink, invisible on the bar). */
export const SNACKBAR_CLOSE = 'text-ink-inverse tv:text-ink-inverse'

/** Ridisegno 2 · 02: the host's entry and exit, the package's classes bare (DS.md §4 «Motion»):
 * rising 8 with a fade in 200 (over the game coming down, `snackbar-from-top`), leaving in 200;
 * «Riduci le animazioni» makes them fades (motion.css). */
export const SnackbarMotion = {
  Enter: 'ed-enter-snackbar',
  Exit: 'ed-exit-snackbar',
} as const

// The game's hint (GameHud) still comes in by these transitions (its card is R2-10's).
// Coming in from the nearest edge in 200 ms, leaving in 150; under «Riduci le animazioni» a fade.
export const SNACKBAR_ENTER = 'transition duration-snackbar-in ease-out'
export const SNACKBAR_LEAVE = 'transition duration-fast ease-out'
export const snackbarFromVariants = cva('opacity-0', {
  variants: {
    form: {
      [SnackbarHostForm.Phone]: 'motion-ok:translate-y-full',
      [SnackbarHostForm.PhoneLand]: 'motion-ok:translate-y-full',
      [SnackbarHostForm.Desk]: 'motion-ok:translate-y-full',
      [SnackbarHostForm.Game]: 'motion-ok:-translate-y-full',
      [SnackbarHostForm.Tv]: 'motion-ok:translate-y-full',
      [SnackbarHostForm.QuickMenu]: 'motion-ok:translate-y-full',
      [SnackbarHostForm.QuickMenuOver]: 'motion-ok:translate-y-full',
    },
  },
})
