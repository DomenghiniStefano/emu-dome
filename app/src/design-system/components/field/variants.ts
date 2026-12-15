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
export const FIELD = 'flex min-w-0 flex-col gap-(--d-gap) font-sans'

// The label: the label role, `ink`, always there (bundle.css `.ed-field__label`).
export const FIELD_LABEL = 'text-(length:--d-label-fs) leading-(--d-label-lh) font-medium text-ink'

// A control and the reason it cannot be used, right under it (bundle.css `.ed-unavail`).
export const UNAVAILABLE = 'flex flex-col items-start gap-1.5'

export const noteVariants = cva(
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal tv:font-medium',
  {
    variants: {
      tone: {
        [NoteTone.Help]: 'text-ink-muted',
        [NoteTone.Error]: 'flex items-start gap-1 text-ink',
        [NoteTone.Warning]: 'flex items-start gap-1 text-ink',
      },
    },
    defaultVariants: { tone: NoteTone.Help },
  },
)

// The note's icon: as tall as the caption's line, 1 px in from its edge; an error's `circle-x` in
// `danger`, a warning's `triangle-alert` in `warning`.
export const NOTE_ICON = 'icon size-(--d-caption-lh) p-px'
export const NOTE_ICON_TONE = { error: 'text-danger', warning: 'text-warning' } as const
