import { cva } from 'class-variance-authority'

// What a field's note says (Kit «Input» anatomy, PATTERNS «Non disponibile»): one line under the
// control, in the caption's size.
export const NoteTone = {
  // Help, or a plain fact about why something is off («Ancora nessun salvataggio»): `ink-muted`.
  Help: 'help',
  // What went wrong with the value and what to do («Questa cartella non esiste. Scegline
  // un’altra.»): `ink` with `circle-x` in `danger`.
  Error: 'error',
  // A fault to fix or a conflict (a file that cannot be found, a key used elsewhere): `ink` with
  // `triangle-alert` in `warning`.
  Warning: 'warning',
} as const
export type NoteTone = (typeof NoteTone)[keyof typeof NoteTone]

// The label, the control and the note in a column, the density's gap apart (bundle.css
// `.ed-field`).
export const FIELD = 'flex min-w-0 flex-col gap-1.5 font-sans touch:gap-2 tv:gap-3'

// The label: the label role, `ink`, always there (bundle.css `.ed-field__label`).
export const FIELD_LABEL = 'text-label text-ink touch:text-label-touch tv:text-label-tv'

// A control and the reason it cannot be used, right under it (bundle.css `.ed-unavail`).
export const UNAVAILABLE = 'flex flex-col items-start gap-1.5'

export const noteVariants = cva('m-0 text-caption touch:text-caption-touch tv:text-caption-tv', {
  variants: {
    tone: {
      [NoteTone.Help]: 'text-ink-muted',
      [NoteTone.Error]: 'flex items-start gap-1 text-ink',
      [NoteTone.Warning]: 'flex items-start gap-1 text-ink',
    },
  },
  defaultVariants: { tone: NoteTone.Help },
})

// The note's icon: as tall as the caption's line, 1 px in from its edge; an error's `circle-x` in
// `danger`, a warning's `triangle-alert` in `warning`.
export const NOTE_ICON = 'icon size-note-icon p-px touch:size-note-icon-touch tv:size-note-icon-tv'
export const NOTE_ICON_TONE = { error: 'text-danger', warning: 'text-warning' } as const
