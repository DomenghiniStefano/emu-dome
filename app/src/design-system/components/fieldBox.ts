import { cva } from 'class-variance-authority'

// The field's box (bundle.css `.ed-input`), shared by every control drawn as a field: Input,
// Select, DateTimeField, CaptureField. The density's control height and padding, the `tonal`
// fill, radius 12 · 16 · 20, body text.
export const FieldBoxKind = {
  // Where one writes (a text input): the `outline` edge, at 3 : 1, always.
  Text: 'text',
  // A search: a pill with no edge, 16 before the lens, 4 after the last action.
  Search: 'search',
  // A field one does not type in (a select, a date, a key): no edge at rest; `ink-muted` under
  // the pointer (not while unavailable) and on the keyboard's or the controller's focus (`nav-focus:`:
  // a mouse press leaves no edge behind, the Select after a choice).
  Control: 'control',
} as const
export type FieldBoxKind = (typeof FieldBoxKind)[keyof typeof FieldBoxKind]

// Whether a Control's edge answers the pointer and the focus.
export const FieldEdge = {
  Live: 'live',
  // A state's own edge holds over the hover and the focus (a CaptureField listening, in `ink`, or
  // in conflict, in `warning`): the caller draws it.
  Held: 'held',
} as const
export type FieldEdge = (typeof FieldEdge)[keyof typeof FieldEdge]

export const fieldBoxVariants = cva(
  'box-border flex h-control min-w-0 items-center gap-1.5 rounded-md border border-solid bg-tonal px-3 text-left font-sans text-body text-ink motion-ok:transition-edge touch:h-control-touch touch:gap-2 touch:rounded-lg touch:px-4 touch:text-body-touch tv:h-control-tv tv:gap-3 tv:rounded-xl tv:px-6 tv:text-body-tv',
  {
    variants: {
      kind: {
        [FieldBoxKind.Text]: 'border-outline',
        [FieldBoxKind.Search]:
          'rounded-full border-transparent pr-1 pl-4 touch:rounded-full touch:pr-1 touch:pl-4 tv:rounded-full tv:pr-1 tv:pl-4',
        [FieldBoxKind.Control]: 'border-transparent',
      },
      edge: { [FieldEdge.Live]: '', [FieldEdge.Held]: '' },
    },
    compoundVariants: [
      {
        kind: FieldBoxKind.Control,
        edge: FieldEdge.Live,
        class:
          'nav-focus:border-ink-muted not-aria-disabled:not-disabled:pointer-hover:border-ink-muted',
      },
    ],
    defaultVariants: { kind: FieldBoxKind.Text, edge: FieldEdge.Live },
  },
)

/** A Lucide icon at the start of a field (the search's lens): the density's icon, `ink-muted`. */
export const FIELD_ICON = 'icon size-icon-sm text-ink-muted touch:size-icon tv:size-icon-lg'
