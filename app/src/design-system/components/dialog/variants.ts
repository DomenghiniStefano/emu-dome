import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Dialog» (DS v2, v2.1, v2.2): a question or a notice that stops everything until it is
// answered. One component, three looks by the density around it, never by a prop: a window on the
// desktop, a sheet from the bottom on the phone, a centred panel in TV. Opaque (`surface-high`,
// the phone's sheet `surface-sheet`), radius 28, padding 24 (TV 32); its Medium buttons take the
// overlay's ink veil (`data-surface`, lib/surface.ts) and a List in it is one level higher
// (`surface-highest`, list/variants.ts reads `data-slot="dialog"`).

// The tone, with the icon in its head for a real Warning or Error.
export const DialogTone = {
  // A question («Riprendere Pocket Quest Advance?»): no icon.
  Neutral: 'neutral',
  // A confirmation that throws something away («Eliminare lo slot 3?»): no icon, the bin is in
  // the High·Danger button.
  Destructive: 'destructive',
  // Something that loses progress if one goes on («Il salvataggio è lento»): `triangle-alert`.
  Warning: 'warning',
  // Something failed («Il salvataggio non si può leggere»): `circle-x`.
  Error: 'error',
} as const
export type DialogTone = (typeof DialogTone)[keyof typeof DialogTone]

// Its width.
export const DialogSize = {
  // 512 on the desktop, the whole width on the phone, 896 in TV (512 holding a Menu).
  Normal: 'normal',
  // 896 (`ed-dialog--wide`).
  Wide: 'wide',
  // As wide as its content, at most 896 (`ed-dialog--fit`): the image choice.
  Fit: 'fit',
  // The phone on its side (`ed-dialog--landscape`): a 480 window centred, radius 28 on every
  // corner, no handle, padding 24, the actions in a row on the right. Elsewhere the Normal one.
  Landscape: 'landscape',
} as const
export type DialogSize = (typeof DialogSize)[keyof typeof DialogSize]

/** The scrim over the page, holding the dialog: centred, on the phone at the bottom edge (on its
 * side centred again). Blurred `blur-dim`, on the phone `blur-veil`. */
export const dialogOverlayVariants = cva(
  'fixed inset-0 z-dialog grid place-items-center overflow-hidden bg-scrim p-layout-margin backdrop-blur-dim touch:p-0 touch:backdrop-blur-veil',
  {
    variants: {
      size: {
        [DialogSize.Normal]: 'touch:items-end',
        [DialogSize.Wide]: 'touch:items-end',
        [DialogSize.Fit]: 'touch:items-end',
        [DialogSize.Landscape]: 'touch:items-center',
      },
    },
    defaultVariants: { size: DialogSize.Normal },
  },
)

// The panel. On the phone the sheet's radius only on top, its handle's room above (12) and the
// system's bar below, the floating shadow (bundle.css: the sheet's own shadow loses to the
// overlays' `shadow-lg` rule). It enters fading in from `scale-enter`, the sheet rising.
export const dialogVariants = cva(
  'relative z-dialog flex max-h-dialog-max w-lg max-w-full flex-col gap-2 rounded-2xl bg-surface-high p-6 font-sans text-ink shadow-dialog motion-ok:animate-dialog-in touch:max-h-dialog-max-touch touch:w-full touch:rounded-b-none touch:bg-surface-sheet touch:pt-dialog-sheet-top touch:pb-dialog-sheet-bottom touch:shadow-lg touch:motion-ok:animate-sheet-in tv:max-h-dialog-max-tv tv:w-4xl tv:gap-4 tv:p-8 tv:has-[[data-slot=menu]]:w-lg',
  {
    variants: {
      size: {
        [DialogSize.Normal]: '',
        [DialogSize.Wide]: 'w-4xl touch:w-full',
        [DialogSize.Fit]: 'w-fit max-w-dialog-fit touch:w-full touch:max-w-full',
        [DialogSize.Landscape]:
          'touch:w-dialog-landscape touch:rounded-2xl touch:p-6 touch:motion-ok:animate-dialog-in',
      },
      // Without a safe exit the sheet has no handle: its padding on top is the plain 24.
      locked: { true: 'touch:pt-6', false: '' },
    },
    defaultVariants: { size: DialogSize.Normal, locked: false },
  },
)
export type DialogVariants = VariantProps<typeof dialogVariants>

export const DIALOG_HEAD = 'flex items-start gap-3 tv:gap-4'
/** The tone's icon sits on the title's first line: as tall as `heading`'s line. */
export const dialogIconVariants = cva(
  'grid h-(--text-heading--line-height) flex-none place-items-center touch:h-(--text-heading-touch--line-height) tv:h-(--text-heading-tv--line-height)',
  {
    variants: {
      tone: {
        [DialogTone.Neutral]: '',
        [DialogTone.Destructive]: '',
        [DialogTone.Warning]: 'text-warning',
        [DialogTone.Error]: 'text-danger',
      },
    },
  },
)
export const DIALOG_ICON = 'icon size-icon touch:size-icon-lg tv:size-icon-xl'
export const DIALOG_TITLES = 'flex min-w-0 flex-1 flex-col gap-1 tv:gap-2'
export const DIALOG_TITLE = 'm-0 text-heading touch:text-heading-touch tv:text-heading-tv'
export const DIALOG_TEXT = 'm-0 text-body text-ink touch:text-body-touch tv:text-body-tv'
/** In TV the text is `body-tv` 450 (bundle.css), the metadata keeps the dialog's 400. */
export const DIALOG_META =
  'm-0 text-body text-ink-muted touch:text-body-touch tv:text-body-tv tv:font-normal'
/** The phone's cover in the head (a Menu's game): as wide as a control, 2:3. */
export const DIALOG_THUMB =
  'aspect-2/3 w-control flex-none overflow-hidden rounded-xs shadow-sm touch:w-control-touch tv:w-control-tv'
/** The ×: desktop only, pulled into the padding's corner. */
export const DIALOG_CLOSE = '-mr-1 touch:hidden tv:hidden'
/** The body scrolls; it keeps room for the focus ring of what is at its edges. */
export const DIALOG_BODY =
  '-m-ring-room flex min-h-0 flex-col gap-2 overflow-auto p-ring-room tv:-m-ring-room-tv tv:gap-4 tv:p-ring-room-tv'

// The actions: on the right, the High last; on the phone one under the other, full width; in TV on
// the left. Stacked (`ed-dialog__foot--stack`, two labels too long for one row): one column as wide
// as the longest, on the right (TV on the left).
export const dialogFootVariants = cva('mt-2 tv:mt-4', {
  variants: {
    stack: {
      true: 'grid grid-cols-dialog-stack items-stretch justify-end gap-2 touch:grid-cols-1 touch:justify-stretch tv:justify-start tv:gap-4',
      false:
        'flex flex-wrap items-center justify-end gap-2 touch:flex-col touch:items-stretch tv:justify-start tv:gap-4',
    },
    landscape: {
      true: 'touch:flex-row touch:items-center touch:justify-end',
      false: '',
    },
  },
  defaultVariants: { stack: false, landscape: false },
})
/** An action on the phone's sheet: the whole width (not on its side). */
export const DIALOG_ACTION_SHEET = 'touch:w-full'
/** The note above the actions, on a line of its own. */
export const DIALOG_NOTE = 'basis-full'

/** The handle (phone only, while it can be dragged away): a 32 × 4 bar 8 from the top, in a strip
 * as tall as the padding above the head so the thumb can catch it. */
export const DIALOG_HANDLE =
  'absolute inset-x-0 top-0 hidden h-7 cursor-grab touch-none justify-center pt-2 touch:flex'
export const DIALOG_HANDLE_BAR = 'h-1 w-8 rounded-full bg-outline'

// The image choice (`ed-imagepick`, was CoverPicker): covers 2:3 with their caption, in a row that
// wraps (96 a column, TV 128); on the phone three columns. After the group, the place for one's
// own image.
export const IMAGEPICK = 'flex flex-wrap gap-3 touch:grid touch:grid-cols-3 tv:pt-5'
/** The radiogroup lays its options in the row with the place for one's own image. */
export const IMAGEPICK_GROUP = 'contents'
export const IMAGEPICK_OPTION =
  'group/pick relative flex w-pick min-w-0 cursor-pointer flex-col gap-1.5 border-0 bg-transparent p-0 text-left font-sans touch:w-auto tv:w-pick-tv'
/** The cover: the ring around it while its option has the focus, and in TV it grows from its foot
 * (`data-ring="cover"`, styles/focus.css); lighter under the pointer. */
export const IMAGEPICK_COVER =
  'block aspect-2/3 w-full overflow-hidden rounded-sm pointer-hover:brightness-108 tv:origin-bottom motion-ok:tv:transition-transform motion-ok:tv:duration-fast motion-ok:tv:ease-out'
/** The check on the chosen one: `surface-inverse`, top right. */
export const IMAGEPICK_CHECK =
  'absolute top-1.5 right-1.5 z-raised hidden size-icon place-items-center rounded-full bg-surface-inverse text-ink-inverse shadow-sm group-data-[state=checked]/pick:grid touch:size-icon-lg tv:size-icon-xl'
export const IMAGEPICK_CHECK_GLYPH =
  'size-choice-glyph stroke-3 touch:size-choice-glyph-touch tv:size-choice-glyph-tv'
export const IMAGEPICK_CAPTION =
  'flex flex-col text-caption text-ink-muted group-data-[state=checked]/pick:text-ink touch:text-caption-touch tv:text-caption-tv'
export const IMAGEPICK_DETAIL = 'text-ink-muted'
/** The dashed place for one's own image: a button as tall as a cover. */
export const IMAGEPICK_ADD =
  'grid aspect-2/3 w-full cursor-pointer place-items-center content-center gap-1.5 rounded-sm border border-dashed border-outline bg-transparent p-2 text-center font-sans text-caption text-ink pointer-hover:bg-tonal-hover touch:text-caption-touch tv:text-caption-tv'
export const IMAGEPICK_ADD_ICON = 'icon size-icon text-ink-muted touch:size-icon-lg tv:size-icon-xl'
