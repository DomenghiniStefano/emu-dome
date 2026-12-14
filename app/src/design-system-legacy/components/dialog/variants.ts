import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export const DialogTone = {
  // A question or a notice: the title in ink.
  Default: 'default',
  // Something failed (G02 cannot start, E11 the emulator stopped).
  Danger: 'danger',
  // Something needs a look but nothing is lost (E04 the save cannot be read, E12 slow).
  Warning: 'warning',
} as const
export type DialogTone = (typeof DialogTone)[keyof typeof DialogTone]

export const DialogSize = {
  // A question with its answers (FlowDialog): 520px at most, centred.
  Default: 'default',
  // A choice laid out wide (L12 «Scegli la copertina»): the panel's width, the screen behind
  // blurred; the panel scrolls when the window is short. The 8px blur and the 640px width are
  // not design system values yet (design, spec Decision 5).
  Wide: 'wide',
  // The search everywhere (X01, #32): the panel's width, near the top of the window
  // (`palette-top`), no padding of its own (its rows are edge to edge); its list scrolls when the
  // window is short. On the phone (#214) the whole screen, no edge or corners, kept clear of the
  // system's bars and the camera (`safe-*`), so the field sits under the status bar, never under
  // the camera, and the results fill the rest.
  Palette: 'palette',
  // A choice from the sofa (Settings in TV mode, #30, TvChoiceSheet): the whole screen, the
  // glass over the blurred screen behind, no edge, corners or padding of its own (the sheet
  // lays out its column).
  TvSheet: 'tvSheet',
  // A small panel of a section's own things (the Cloud section's «Gestisci»): Default on the
  // desktop and in TV mode; on the phone a sheet that rises from the bottom edge, the window's
  // whole width, square at the bottom, kept clear of the system's bar (`sheet-bottom`). Its
  // rise is motion.css's (`data-size="sheet"`).
  Sheet: 'sheet',
} as const
export type DialogSize = (typeof DialogSize)[keyof typeof DialogSize]

// One column as wide as the window less its gutter (`minmax(0,1fr)`): a panel never grows past
// it, whatever its content (a long path without a break point, #29 on a 412 px phone).
export const dialogOverlayVariants = cva(
  'fixed inset-legacy-0 z-legacy-dialog grid bg-legacy-scrim p-legacy-12',
  {
    variants: {
      size: {
        [DialogSize.Default]: 'grid-cols-[minmax(0,1fr)] place-items-center',
        [DialogSize.Wide]: 'grid-cols-[minmax(0,1fr)] place-items-center backdrop-blur-legacy-dim',
        [DialogSize.Palette]:
          'grid-cols-[minmax(0,1fr)] items-start justify-items-center pt-legacy-palette-top touch:p-legacy-0',
        [DialogSize.TvSheet]: 'grid-cols-[minmax(0,1fr)] p-legacy-0 backdrop-blur-legacy-dim',
        [DialogSize.Sheet]:
          'grid-cols-[minmax(0,1fr)] place-items-center touch:items-end touch:p-legacy-0',
      },
    },
    defaultVariants: { size: DialogSize.Default },
  },
)

// TV mode: every panel (not the full-screen TvSheet, which has its own TV sizes) is drawn at the
// desk's sizes and shown `legacy-zoom-tv` larger, as the quick menu is (#233), so every dialog of every
// screen gets the TV's reading size here, in one place.
export const dialogContentVariants = cva('legacy-glass-thick flex flex-col', {
  variants: {
    size: {
      [DialogSize.Default]:
        'w-full max-w-legacy-dialog gap-legacy-8 p-legacy-dialog-pad tv:legacy-zoom-tv',
      [DialogSize.Wide]:
        'max-h-full w-legacy-panel max-w-full gap-legacy-8 overflow-auto p-legacy-dialog-pad tv:legacy-zoom-tv',
      [DialogSize.Palette]:
        'max-h-full w-legacy-panel max-w-full gap-legacy-0 overflow-hidden p-legacy-0 tv:legacy-zoom-tv touch:size-full touch:max-h-none touch:rounded-none touch:border-0 touch:pt-legacy-safe-top touch:pr-legacy-safe-right touch:pb-legacy-safe-bottom touch:pl-legacy-safe-left',
      [DialogSize.TvSheet]:
        'size-full min-h-legacy-0 gap-legacy-0 overflow-hidden rounded-none border-0 p-legacy-0 shadow-none',
      [DialogSize.Sheet]:
        'max-h-full w-full max-w-legacy-dialog gap-legacy-12 overflow-auto p-legacy-dialog-pad tv:legacy-zoom-tv touch:max-w-none touch:rounded-b-none touch:border-b-0 touch:pb-legacy-sheet-bottom',
    },
  },
  defaultVariants: { size: DialogSize.Default },
})

export const DialogTitleSize = {
  // A dialog's question (FlowDialog).
  Dialog: 'dialog',
  // The title over a wide choice (L12), in the heading step.
  Heading: 'heading',
  // The title of a full-screen choice from the sofa (DialogSize.TvSheet), and its description
  // (DialogDescriptionSize.Tv): the TV display and lead types.
  Tv: 'tv',
} as const
export type DialogTitleSize = (typeof DialogTitleSize)[keyof typeof DialogTitleSize]

export const DialogDescriptionSize = {
  // Under a dialog's title: the body's type.
  Default: 'default',
  // Under a TV sheet's title (DialogTitleSize.Tv): the TV lead's type.
  Tv: 'tv',
} as const
export type DialogDescriptionSize =
  (typeof DialogDescriptionSize)[keyof typeof DialogDescriptionSize]

// A word longer than the line (a path, a file name) breaks anywhere rather than overflowing.
export const dialogDescriptionVariants = cva('m-legacy-0 text-legacy-ink-muted wrap-anywhere', {
  variants: {
    size: {
      [DialogDescriptionSize.Default]: 'text-legacy-body',
      [DialogDescriptionSize.Tv]: 'text-legacy-tv-lead',
    },
  },
  defaultVariants: { size: DialogDescriptionSize.Default },
})

export const dialogTitleVariants = cva('m-legacy-0 wrap-anywhere', {
  variants: {
    tone: {
      [DialogTone.Default]: 'text-legacy-ink',
      [DialogTone.Danger]: 'text-legacy-danger',
      [DialogTone.Warning]: 'text-legacy-warning',
    },
    size: {
      [DialogTitleSize.Dialog]: 'text-legacy-dialog',
      [DialogTitleSize.Heading]: 'text-legacy-heading',
      [DialogTitleSize.Tv]: 'text-legacy-tv-display',
    },
  },
  defaultVariants: { tone: DialogTone.Default, size: DialogTitleSize.Dialog },
})
export type DialogTitleVariants = VariantProps<typeof dialogTitleVariants>

export const DialogFooterLayout = {
  // One row at the end, wrapping when it must: a dialog's actions.
  Row: 'row',
  // Three actions or more (G05 «Aspetta» / «Gioca comunque» / «Annulla», #195; E03, «Chiudere
  // senza salvare?»): the same row on the desktop; on the phone one column at the end, the last
  // action (the main one) on top, each drawn at its own compact height with the touch minimum
  // taken by an invisible area (as ButtonSize.RowTool), 16 apart so the areas never overlap: no
  // two rows of buttons squeezed together, no slabs.
  Stack: 'stack',
} as const
export type DialogFooterLayout = (typeof DialogFooterLayout)[keyof typeof DialogFooterLayout]

export const dialogFooterVariants = cva('mt-legacy-4 flex flex-wrap justify-end gap-legacy-6', {
  variants: {
    layout: {
      [DialogFooterLayout.Row]: '',
      [DialogFooterLayout.Stack]:
        'touch:flex-col-reverse touch:flex-nowrap touch:items-end touch:gap-legacy-16 touch:*:relative touch:*:before:absolute touch:*:before:inset-x-legacy-0 touch:*:before:top-1/2 touch:*:before:h-legacy-touch touch:*:before:-translate-y-1/2',
    },
  },
  defaultVariants: { layout: DialogFooterLayout.Row },
})
