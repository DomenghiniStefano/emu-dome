import { cva } from 'class-variance-authority'
import { FieldBoxKind, FieldEdge, fieldBoxVariants } from '@/design-system/components/fieldBox'

// What a CaptureField is doing.
export const CaptureState = {
  // At rest: the Control field's edge (none, `ink-muted` under the pointer and on the focus).
  Idle: 'idle',
  // Listening: the `ink` edge and the focus ring, one outline, however the focus got there.
  Listening: 'listening',
  // In conflict: the `warning` edge (the warning itself under the field, Field's `warning`).
  Conflict: 'conflict',
} as const
export type CaptureState = (typeof CaptureState)[keyof typeof CaptureState]

// A CaptureField (bundle.css `.ed-capture`): the field's box, as wide as what it holds and at least
// four controls wide, so «Premi un tasto» does not move the row. Listening and in conflict its edge
// is the state's own and holds over the hover and the focus (`FieldEdge.Held`). The least width
// comes after the field box, whose `min-w-0` would otherwise win the merge.
const CAPTURE_MIN = 'min-w-(--d-capture-min)'
export const captureVariants = cva('w-max cursor-pointer', {
  variants: {
    state: {
      [CaptureState.Idle]: [fieldBoxVariants({ kind: FieldBoxKind.Control }), CAPTURE_MIN],
      [CaptureState.Listening]: [
        fieldBoxVariants({ kind: FieldBoxKind.Control, edge: FieldEdge.Held }),
        CAPTURE_MIN,
        'border-ink outline-(length:--d-ring) outline-offset-(--d-ring-off) outline-focus-ring outline-solid',
      ],
      [CaptureState.Conflict]: [
        fieldBoxVariants({ kind: FieldBoxKind.Control, edge: FieldEdge.Held }),
        CAPTURE_MIN,
        'border-warning',
      ],
    },
  },
  defaultVariants: { state: CaptureState.Idle },
})

// No key yet: «Nessun tasto», caption in `ink-muted`, 400 in TV too (bundle.css 332).
export const CAPTURE_HINT =
  'text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
// The seconds left while listening, at the end in `ink-muted`.
export const CAPTURE_COUNT = 'ml-auto text-ink-muted tabular-nums'
