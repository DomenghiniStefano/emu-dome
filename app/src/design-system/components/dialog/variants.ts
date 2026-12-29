import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Dialog» (DS v2, v2.1, v2.2): a question or a notice that stops everything until it is
// answered. One component, its look by the density around it, never by a prop: a window on the
// desktop, a sheet from the bottom on the phone (on its side the 480 landscape window, Dialog.vue),
// a centred panel in TV. Opaque (`surface-high`,
// the phone's sheet `surface-sheet`), radius 28, padding 24 (TV 32); its Medium buttons take the
// overlay's ink veil (`data-surface`, lib/surface.ts) and a List in it is one level higher
// (`surface-highest`, list/variants.ts reads `data-slot="ed-dialog"`).

// The tone, with the icon in its head for a real Warning or Error.
export const DialogTone = {
  // A question («Riprendere Pocket Quest Advance?»): no icon.
  Neutral: 'neutral',
  // Something that loses progress if one goes on («Il salvataggio è lento»): `triangle-alert`.
  Warning: 'warning',
  // Something failed («Il salvataggio non si può leggere»): `circle-x`; and a confirmation that
  // throws something away («Eliminare lo slot 3?»), drawn without its icon (`icon` false: the bin
  // is in the High·Danger button).
  Danger: 'danger',
} as const
export type DialogTone = (typeof DialogTone)[keyof typeof DialogTone]

// Ridisegno 2 · 02: its form (DS.md §3 «quale contenitore», §4 «Dialog»).
export const DialogForm = {
  // The window on the desktop, the sheet from the bottom on the phone (no handle unless `drag`),
  // the centred panel in TV.
  Sheet: 'sheet',
  // A confirmation or a notice that blocks (`ed-dialog--basic`): centred on the phone too, at most
  // 560 (phone 400, TV 880), radius 28, an alertdialog; text actions on the right, the confirmation
  // last (stacked: one under the other, the confirmation on top). No ×, no handle.
  Basic: 'basic',
  // A short task that needs attention (`ed-dialog--fullscreen`): on the phone the whole screen,
  // its head 56 with the × «Annulla» on the left, the title, a small High on the right; no foot.
  // The same head in the large window on the desktop and in the full-height panel in TV.
  Fullscreen: 'fullscreen',
} as const
export type DialogForm = (typeof DialogForm)[keyof typeof DialogForm]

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
  // Dialog takes it by itself on the phone on its side (#461); DialogPanel at rest by this prop.
  Landscape: 'landscape',
} as const
export type DialogSize = (typeof DialogSize)[keyof typeof DialogSize]

/** The scrim over the page, holding the dialog: centred, on the phone at the bottom edge (on its
 * side centred again). Blurred `blur-dim`, on the phone `blur-veil`. One column as wide as the
 * scrim (`grid-cols-1`, `minmax(0, 1fr)`): an `auto` column grew to the content's longest
 * unbreakable line, so the sheet's `max-w-full` (bundle.css `.ed-dialog{max-width:100%}`) let it
 * spill past the screen (#461). */
export const dialogOverlayVariants = cva(
  'fixed inset-0 z-dialog grid grid-cols-1 place-items-center overflow-hidden bg-scrim p-layout-margin backdrop-blur-dim touch:p-0 touch:backdrop-blur-veil',
  {
    variants: {
      size: {
        [DialogSize.Normal]: 'touch:items-end',
        [DialogSize.Wide]: 'touch:items-end',
        [DialogSize.Fit]: 'touch:items-end',
        [DialogSize.Landscape]: 'touch:items-center',
      },
      // Ridisegno 2 · 02: the basic one centred on the phone within the page's margin; the
      // full-screen one fills it.
      form: {
        [DialogForm.Sheet]: '',
        [DialogForm.Basic]:
          'touch:items-center touch:p-layout-margin touch:landscape:py-layout-margin-touch',
        [DialogForm.Fullscreen]: 'touch:items-stretch',
      },
    },
    defaultVariants: { size: DialogSize.Normal, form: DialogForm.Sheet },
  },
)

// The panel. On the phone the sheet's radius only on top, the system's bar below, the floating
// shadow (bundle.css: the sheet's own shadow loses to the overlays' `shadow-lg` rule). Its entry and
// exit are the package's motion classes (`ed-enter-dialog`, `ed-enter-sheet`…), put on it bare by
// DialogPanel (motion.css's reduced-motion rules match the bare class only).
export const dialogVariants = cva(
  'relative z-dialog flex max-h-(--d-dialog-max-h) w-(--d-dialog-w) max-w-full flex-col gap-(--d-gap-lg) rounded-(--d-r-sheet) bg-surface-high p-(--d-dialog-pad) font-sans text-ink shadow-dialog touch:rounded-b-none touch:bg-surface-sheet touch:pb-(--d-sheet-pad-bottom) touch:shadow-lg tv:has-[[data-slot=ed-menu]]:w-lg',
  {
    variants: {
      size: {
        [DialogSize.Normal]: '',
        [DialogSize.Wide]: 'w-4xl touch:w-full',
        [DialogSize.Fit]: 'w-fit max-w-dialog-fit touch:w-full touch:max-w-full',
        [DialogSize.Landscape]:
          'touch:w-dialog-landscape touch:rounded-(--d-r-sheet) touch:p-(--d-dialog-pad)',
      },
      // Ridisegno 2 · 02: only a sheet that is dragged has the handle (`ed-dialog--drag`), and its
      // room above the head (24 + 12); the others the plain 24.
      drag: { true: 'touch:pt-(--d-sheet-pad-top)', false: 'touch:pt-(--d-dialog-pad)' },
      form: {
        [DialogForm.Sheet]: '',
        [DialogForm.Basic]:
          'max-h-(--d-dialog-basic-max-h) w-(--d-dialog-basic-w) min-w-(--d-dialog-basic-min) shadow-lg touch:rounded-(--d-r-sheet) touch:pb-(--d-dialog-pad)',
        [DialogForm.Fullscreen]:
          'w-4xl tv:h-full touch:h-full touch:max-h-none touch:w-full touch:gap-5 touch:rounded-none touch:pr-(--d-dialog-full-pr) touch:pl-(--d-dialog-full-pl) touch:pt-(--d-dialog-full-pt) touch:pb-(--d-dialog-full-pb) touch:shadow-none',
      },
    },
    defaultVariants: { size: DialogSize.Normal, drag: false, form: DialogForm.Sheet },
  },
)
export type DialogVariants = VariantProps<typeof dialogVariants>

/** A basic Dialog whose text actions carry icons: TV wider, so they stay on one row. */
export const DIALOG_BASIC_ICONS = 'tv:w-(--d-dialog-basic-w-icons)'

export const DIALOG_HEAD = 'flex items-start gap-3 tv:gap-4'
/** The tone's icon sits on the title's first line: as tall as `heading`'s line. */
export const dialogIconVariants = cva('grid h-(--d-heading-lh) flex-none place-items-center', {
  variants: {
    tone: {
      [DialogTone.Neutral]: '',
      [DialogTone.Warning]: 'text-warning',
      [DialogTone.Danger]: 'text-danger',
    },
  },
})
export const DIALOG_ICON = 'icon size-(--d-icon-solo)'
export const DIALOG_TITLES = 'flex min-w-0 flex-1 flex-col gap-1 tv:gap-2'
export const DIALOG_TITLE = 'm-0 text-(length:--d-heading-fs) leading-(--d-heading-lh) font-medium'
export const DIALOG_TEXT =
  'm-0 text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-ink tv:font-book'
/** In TV the text is 450 (bundle.css), the metadata keeps the dialog's 400. */
export const DIALOG_META =
  'm-0 text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-ink-muted'
/** Ridisegno 17: a path as the metadata (`ed-dialog__meta` holding `ed-path`, G02): label weight,
 * broken anywhere, at most two lines (an Android URI or a deep path has no spaces). */
export const DIALOG_PATH =
  'm-0 line-clamp-2 text-(length:--d-body-fs) leading-(--d-body-lh) font-medium wrap-anywhere text-ink-muted'
/** Ridisegno 17: a file's name as a text (G02, in `<strong>`): broken anywhere, like the path. */
export const DIALOG_FILE = `${DIALOG_TEXT} wrap-anywhere`
/** The phone's cover in the head (a Menu's game): as wide as a control, 4:5 like every cover
 * (UX decision 45). */
export const DIALOG_THUMB = 'aspect-4/5 w-(--d-ctl) flex-none overflow-hidden rounded-xs shadow-sm'
/** The ×: desktop only, pulled into the padding's corner. */
export const DIALOG_CLOSE = '-mr-1 touch:hidden tv:hidden'
/** A list sheet in the phone's landscape window: it has no handle there, so the × stays. */
export const DIALOG_CLOSE_SIDE = 'touch:inline-flex'
/** The body scrolls; it keeps room for the focus ring of what is at its edges, at its sides that of
 * a choice row too, which hangs out of the column (`--d-dialog-room`, Ridisegno 25f). In the phone's
 * landscape window it grows to its content instead: the scroller around the head scrolls it. */
export const dialogBodyVariants = cva(
  '-mx-(--d-dialog-room) -my-(--d-ring-room) flex min-h-0 flex-col gap-(--d-gap-lg) overflow-auto px-(--d-dialog-room) py-(--d-ring-room)',
  {
    variants: {
      landscape: { true: 'touch:shrink-0 touch:overflow-visible', false: '' },
      basic: { true: 'shrink-0 overflow-visible', false: '' },
    },
    defaultVariants: { landscape: false, basic: false },
  },
)

/** UX decision 57 (name not in the Kit, `ed-dialog__scroll`): around the head and the body. No box
 * of its own (`contents`) except in the phone's landscape window, where the 360 px height left the
 * body a sliver: there the title, the text and the body scroll together and only the actions stay
 * fixed. It keeps the ring's room like the body. The basic Dialog does it at every density: its
 * long text is in the head, and its foot stays. */
export const dialogScrollVariants = cva('contents', {
  variants: {
    landscape: {
      true: 'touch:-mx-(--d-dialog-room) touch:-my-(--d-ring-room) touch:flex touch:min-h-0 touch:flex-col touch:gap-(--d-gap-lg) touch:overflow-x-hidden touch:overflow-y-auto touch:overscroll-contain touch:px-(--d-dialog-room) touch:py-(--d-ring-room) touch:touch-pan-y',
      false: '',
    },
    basic: {
      true: '-mx-(--d-dialog-room) -my-(--d-ring-room) flex min-h-0 flex-col gap-(--d-gap-lg) overflow-x-hidden overflow-y-auto overscroll-contain px-(--d-dialog-room) py-(--d-ring-room) touch:touch-pan-y',
      false: '',
    },
  },
  defaultVariants: { landscape: false, basic: false },
})

// The actions: on the right, the High last; on the phone one under the other, full width; in TV on
// the left. Stacked (`ed-dialog__foot--stack`, two labels too long for one row): one column as wide
// as the longest, on the right (TV on the left).
export const dialogFootVariants = cva('mt-2 tv:mt-4', {
  variants: {
    stack: {
      true: 'grid grid-cols-dialog-stack items-stretch justify-end gap-(--d-gap-lg) touch:grid-cols-1 touch:justify-stretch tv:justify-start',
      false:
        'flex flex-wrap items-center justify-end gap-(--d-gap-lg) touch:flex-col touch:items-stretch tv:justify-start',
    },
    landscape: {
      true: 'touch:flex-row touch:items-center touch:justify-end',
      false: '',
    },
  },
  defaultVariants: { stack: false, landscape: false },
})
/** Ridisegno 2 · 02: the basic Dialog's text actions on the right, 4 apart, on every density (their
 * own width on the phone too); stacked (`ed-dialog__foot--stack`), one under the other on the
 * right, the confirmation on top (bundle.css 2962-2965). */
export const DIALOG_FOOT_BASIC = 'mt-2 flex flex-wrap items-center justify-end gap-1 tv:mt-4'
export const DIALOG_FOOT_BASIC_STACK = 'mt-2 flex flex-col items-end gap-1 tv:mt-4'
/** The full-screen Dialog's head (bundle.css 3268-3272): at least 56, its items centred 8 apart,
 * the title at `subhead`, the metadata at `caption`, the × and the action at their size. */
export const DIALOG_HEAD_FULL = 'flex min-h-14 items-center gap-2'
export const DIALOG_TITLE_FULL =
  'm-0 text-(length:--d-subhead-fs) leading-(--d-subhead-lh) font-medium'
export const DIALOG_META_FULL =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
export const DIALOG_HEAD_ACTION = 'flex-none'
/** Its body takes the rest of the screen. */
export const DIALOG_BODY_FULL = 'flex-1'

/** Ridisegno 2 · 02: the package's motion classes (DS.md §4 «Motion», styles/motion.css), bare
 * on the element: the window fades in from 0.96, the phone's sheet and full-screen Dialog rise
 * from the bottom; their exits are shorter. A dragged sheet let go settles. */
export const DialogMotion = {
  EnterDialog: 'ed-enter-dialog',
  ExitDialog: 'ed-exit-dialog',
  EnterSheet: 'ed-enter-sheet',
  ExitSheet: 'ed-exit-sheet',
  Settle: 'ed-sheet-settle',
  EnterScrim: 'ed-enter-scrim',
  ExitScrim: 'ed-exit-scrim',
} as const

/** An action on the phone's sheet: the whole width (not on its side). */
export const DIALOG_ACTION_SHEET = 'touch:w-full'
/** The note above the actions, on a line of its own. */
export const DIALOG_NOTE = 'basis-full'

/** The handle (phone only, while it can be dragged away): a 32 × 4 bar 8 from the top, in a strip
 * as tall as the padding above the head so the thumb can catch it. */
export const DIALOG_HANDLE =
  'absolute inset-x-0 top-0 hidden h-7 cursor-grab touch-none justify-center pt-2 touch:flex'
export const DIALOG_HANDLE_BAR = 'h-1 w-8 rounded-full bg-outline'

// The image choice (`ed-imagepick`, was CoverPicker): covers 4:5 with their caption, in a row that
// wraps (96 a column, TV 128); on the phone three columns. After the group, the place for one's
// own image.
export const IMAGEPICK = 'flex flex-wrap gap-3 touch:grid touch:grid-cols-3 tv:pt-5'
/** The radiogroup lays its options in the row with the place for one's own image. */
export const IMAGEPICK_GROUP = 'contents'
export const IMAGEPICK_OPTION =
  'group/pick relative flex w-(--d-pick-w) min-w-0 cursor-pointer flex-col gap-1.5 border-0 bg-transparent p-0 text-left font-sans touch:w-auto'
/** The cover: the ring around it while its option has the focus, and in TV it grows from its foot
 * (`data-ring="cover"`, styles/focus.css); lighter under the pointer. 4:5, the GameCover's (bundle.css
 * «GameCover (SPEC §8): 4:5» over `.ed-cover`'s 2:3); the add tile beside it 4:5 too (UX decision 45). */
export const IMAGEPICK_COVER =
  'block aspect-4/5 w-full overflow-hidden rounded-sm pointer-hover:brightness-108 tv:origin-bottom motion-ok:tv:transition-transform motion-ok:tv:duration-fast motion-ok:tv:ease-out'
/** The check on the chosen one: `surface-inverse`, top right. */
export const IMAGEPICK_CHECK =
  'absolute top-1.5 right-1.5 z-raised hidden size-(--d-icon-solo) place-items-center rounded-full bg-surface-inverse text-ink-inverse shadow-sm group-data-[state=checked]/pick:grid'
export const IMAGEPICK_CHECK_GLYPH = 'size-(--d-glyph) stroke-3'
export const IMAGEPICK_CAPTION =
  'flex flex-col text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted group-data-[state=checked]/pick:text-ink'
export const IMAGEPICK_DETAIL = 'text-ink-muted'
/** The dashed place for one's own image: a button as tall as a cover. */
export const IMAGEPICK_ADD =
  'grid aspect-4/5 w-full cursor-pointer place-items-center content-center gap-1.5 rounded-sm border border-dashed border-outline bg-transparent p-2 text-center font-sans text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink pointer-hover:bg-tonal-hover'
export const IMAGEPICK_ADD_ICON = 'icon size-(--d-icon-solo) text-ink-muted'
