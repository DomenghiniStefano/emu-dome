import { FieldBoxKind, fieldBoxVariants } from '@/design-system/components/fieldBox'

// A CaptureField (bundle.css `.ed-capture`): the field's box with no edge at rest, as wide as what
// it holds and at least four controls wide, so «Premi un tasto» does not move the row.
export const CAPTURE = [
  fieldBoxVariants({ kind: FieldBoxKind.Control }),
  'w-max min-w-capture-min cursor-pointer touch:min-w-capture-min-touch tv:min-w-capture-min-tv',
]
// Listening: the `ink` edge and the focus ring, one outline, however the focus got there.
export const CAPTURE_LISTENING =
  'border-ink pointer-hover:border-ink outline-ring outline-offset-ring outline-focus-ring outline-solid tv:outline-ring-tv tv:outline-offset-ring-tv'
// In conflict: the `warning` edge (the warning itself under the field, Field's `warning`).
export const CAPTURE_CONFLICT = 'border-warning pointer-hover:border-warning'

// No key yet: «Nessun tasto», caption in `ink-muted`.
export const CAPTURE_HINT =
  'text-caption text-ink-muted touch:text-caption-touch tv:text-caption-tv'
// The seconds left while listening, at the end in `ink-muted`.
export const CAPTURE_COUNT = 'ml-auto text-ink-muted tabular-nums'
