import { cva } from 'class-variance-authority'

// Kit «ContinueCard» (DS v2, R8): «Continua a giocare», at the top of the Library: the last games,
// their last moment's picture and the quickest way back in. The card takes the game's light (its
// colour at a fixed lightness, `--game-card`) in the dark, on the phone too (bundle.css 1635, a02-000);
// in Chiaro it is `surface`, the colour only in the picture's well (`--game-well`).

/** The row of cards (`ed-continues`): four columns in TV; on the phone a row that scrolls sideways
 * and stops on each card (on its side a column). Ridisegno 2 · 04: on the computer a carousel (bundle-aggiunte-dal-v2.2.css
 * 137-140): equal cards in a row that scrolls sideways, snaps on each card, runs to the window's right
 * edge (the next card cut there), no scrollbar; the trackpad and Shift + wheel scroll it (a plain
 * vertical wheel does not), the arrows in the block's head (ContinueNav) a card at a time, smoothly
 * where motion is allowed. The row keeps the focus ring's room inside it, above, below and before the
 * first card (`--d-ring-room`, given back by the same negative margin), since it clips. */
export const CONTINUES =
  'grid grid-cols-(--d-continues-cols) gap-(--d-continues-gap) continues-desk:flex continues-desk:gap-4 continues-desk:snap-x continues-desk:snap-mandatory continues-desk:-my-(--d-ring-room) continues-desk:-ml-(--d-ring-room) continues-desk:py-(--d-ring-room) continues-desk:pl-(--d-ring-room) continues-desk:scroll-pl-(--d-ring-room) continues-desk:scroll-pr-0 continues-desk:overflow-x-auto continues-desk:overflow-y-hidden continues-desk:overscroll-x-contain continues-desk:-mr-layout-margin continues-desk:pr-layout-margin continues-desk:[scrollbar-width:none] continues-desk:[&::-webkit-scrollbar]:hidden motion-ok:continues-desk:scroll-smooth touch:-mx-4 touch:flex touch:snap-x touch:snap-mandatory touch:scroll-px-4 touch:overflow-x-auto touch:px-4 ' +
  // The phone on its side: the Library's left column, the cards one under the other (a02-005).
  'touch:landscape:mx-0 touch:landscape:flex-col touch:landscape:overflow-visible touch:landscape:px-0'

/** The card: picture and text side by side; in TV upright, the picture 16:9 at its edges. The
 * focus ring on the whole card while its link has the focus. */
export const CONTINUE =
  'relative box-border grid w-(--d-continue-w) min-w-0 grid-cols-(--media-cols) items-start gap-x-4 gap-y-1 rounded-(--d-r-card) bg-(--game-card) p-3 font-sans text-ink shadow-glass-edge light:bg-surface touch:flex-none touch:snap-start touch:shadow-none tv:flex tv:flex-col tv:gap-(--d-continue-gap) tv:overflow-hidden tv:p-0 tv:pb-(--d-continue-pb) continue-focus:outline-solid continue-focus:outline-(length:--d-ring) continue-focus:outline-offset-(--d-ring-off) continue-focus:outline-focus-ring ' +
  // Ridisegno 2 · 04: in the computer's carousel (141-144) min(440, 42 %) wide, the picture 176
  // beside four rows, 4 · 16 apart, 16 inside.
  'in-continues-desk:w-auto in-continues-desk:flex-none in-continues-desk:basis-(--continue-desk-w) in-continues-desk:snap-start in-continues-desk:grid-cols-(--continue-desk-cols) in-continues-desk:grid-rows-(--continue-desk-rows) in-continues-desk:gap-x-4 in-continues-desk:gap-y-1 in-continues-desk:p-4'

/** The last moment's picture, 3:2 in the game's well (TV 16:9 at the card's width); without one,
 * the `save` icon. Dimmed when the game cannot be reached (grey in Chiaro). */
export const continueShotVariants = cva(
  'relative row-span-4 grid aspect-3/2 w-(--d-continue-shot) flex-none place-items-center self-start overflow-hidden rounded-(--d-continue-shot-r) bg-(--game-well) text-ink-faint touch:row-span-3 tv:mb-(--d-continue-shot-mb) tv:aspect-video in-continues-desk:w-(--continue-desk-shot)',
  {
    variants: {
      missing: { true: 'opacity-muted light:opacity-muted-light light:grayscale', false: '' },
    },
    defaultVariants: { missing: false },
  },
)
// Ridisegno 2 · 04 (bundle-aggiunte-dal-v2.2.css 566-567): covering the well in whole pixels, its
// top kept with `top` (`ed-shot--top`, a DS game's upper screen).
export const continueShotImageVariants = cva('absolute inset-0 size-full object-cover pixelated', {
  variants: { top: { true: 'object-top', false: '' } },
  defaultVariants: { top: false },
})
export const CONTINUE_SHOT_ICON = 'icon size-(--d-icon)'

/** The body's parts sit in the card's grid. */
export const CONTINUE_BODY = 'contents'
/** The name, `subhead` 500 on two lines (TV `label` on one); its link covers the whole card. 2 from the top in TV too (bundle.css 1536; 1689 sets the
 * sides only). */
export const continueTitleVariants = cva(
  'col-start-2 row-start-1 m-0 line-clamp-2 pt-0.5 text-(length:--d-subhead-fs) leading-(--d-subhead-lh) font-medium tv:line-clamp-1 tv:px-(--d-continue-x) tv:text-(length:--text-label-tv) tv:leading-(--text-label-tv--line-height)',
  {
    variants: { missing: { true: 'text-ink-muted', false: '' } },
    defaultVariants: { missing: false },
  },
)
// The clamp is the button's own: a button is a block of its own, its title's clamp cannot reach
// inside it.
export const CONTINUE_OPEN =
  'm-0 line-clamp-2 tv:line-clamp-1 cursor-pointer appearance-none border-0 bg-transparent p-0 text-left font-sans text-inherit font-inherit before:absolute before:inset-0'
/** Console and time («GBA · 14 h · oggi»). */
export const CONTINUE_TEXT = 'col-start-2 row-start-2 tv:px-(--d-continue-x)'
/** «Riparte da: …». One line in TV, as the title above it: a second one is cut by the screen. */
export const CONTINUE_FROM =
  'col-start-2 row-start-3 m-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted tv:line-clamp-1 tv:px-(--d-continue-x) tv:font-medium'
/** The one action, above the card's link; on the phone the whole width; none in TV (A opens the
 * details). */
export const CONTINUE_ACTIONS =
  'relative col-start-2 row-start-4 mt-3 flex flex-wrap gap-2 touch:col-span-full touch:*:flex-1 tv:hidden in-continues-desk:self-end'
export const CONTINUE_WARNING = 'col-span-full tv:px-(--d-continue-x)'

// Ridisegno 2 · 04: the carousel's arrows ‹ › in the block's head (DS.md §4 ContinueCard,
// bundle-aggiunte-dal-v2.2.css 156-160, 411): Medium icon buttons 36, 8 apart, on the computer only
// (the phone swipes, TV has its shelf). At an end the arrow is `aria-disabled` but keeps its tonal
// container at full strength, its icon faded (AD R25).
export const CONTINUE_NAV = 'flex flex-none items-center gap-2 touch:hidden tv:hidden'
export const CONTINUE_NAV_BUTTON =
  'size-(--continue-desk-nav) aria-disabled:opacity-100 aria-disabled:*:opacity-carousel-off'
