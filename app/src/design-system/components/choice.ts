// What Checkbox, RadioGroup and Switch share (bundle.css `.ed-choice`, Kit «Markup»): a <label>
// row holding a native input, hidden, and the box drawn after it that follows its state; the row's
// words are the input's name, and a press anywhere on the row changes it. The row is as tall as a
// control (28 · 48 · 64 in the Kit's words; the density's control), its first line centred in it;
// the label's size at weight 400; the ring on the whole row (`data-ring="within"`), set apart.
// Unavailable: native `disabled` (a form's field), the whole row at `opacity-disabled`.
export const CHOICE_ROW =
  'relative -mx-(--d-gap) flex w-fit max-w-(--d-choice-max) cursor-pointer items-start gap-(--d-gap) rounded-sm px-(--d-gap) py-(--d-choice-y) font-sans text-(length:--d-label-fs) leading-(--d-label-lh) font-normal text-ink has-disabled:cursor-not-allowed has-disabled:opacity-disabled'

// The hidden native input: under the row's first line, for nav.ts's steps.
export const CHOICE_INPUT = 'peer sr-only'

// A line as tall as the words', the drawn box centred in it.
export const CHOICE_SLOT = 'flex h-lh flex-none items-center'

// The words, and the optional line of help under them.
export const CHOICE_TEXT = 'flex flex-col'
export const CHOICE_HINT =
  'text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal tv:font-medium text-ink-muted'

// A box or a circle at rest: the `outline` edge (the strong one in TV) on `tonal`; chosen it fills
// with `surface-inverse` (clear, never the accent), the mark in `ink-inverse`.
export const CHOICE_BOX =
  'box-border size-(--d-box) flex-none border-(length:--d-box-border) border-solid border-outline bg-tonal'
// Chosen (`data-state` on the row: `on`, or `mixed` for a Checkbox).
export const CHOICE_ON =
  'choice-mixed:border-surface-inverse choice-mixed:bg-surface-inverse choice-on:border-surface-inverse choice-on:bg-surface-inverse'
