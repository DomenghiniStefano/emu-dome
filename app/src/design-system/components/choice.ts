// What Checkbox, RadioGroup and Switch share (bundle.css `.ed-choice`, Kit «Markup»): a <label>
// row holding a native input, hidden, and the box drawn after it that follows its state; the row's
// words are the input's name, and a press anywhere on the row changes it. The row is as tall as a
// control (28 · 48 · 64 in the Kit's words; the density's control), its first line centred in it;
// the label's size at weight 400; the ring on the whole row (`data-ring="within"`), set apart.
// Unavailable: native `disabled` (a form's field), the whole row at `opacity-disabled`.
export const CHOICE_ROW =
  'group/choice relative -mx-1.5 flex w-fit max-w-full cursor-pointer items-start gap-1.5 rounded-sm px-1.5 py-choice-y font-sans text-label font-normal text-ink has-disabled:cursor-not-allowed has-disabled:opacity-disabled touch:-mx-2 touch:gap-2 touch:px-2 touch:py-choice-y-touch touch:text-label-touch tv:-mx-3 tv:gap-3 tv:px-3 tv:py-choice-y-tv tv:text-label-tv'

// The hidden native input: under the row's first line, for nav.ts's steps.
export const CHOICE_INPUT = 'peer sr-only'

// A line as tall as the words', the drawn box centred in it.
export const CHOICE_SLOT = 'flex h-lh flex-none items-center'

// The words, and the optional line of help under them.
export const CHOICE_TEXT = 'flex flex-col'
export const CHOICE_HINT = 'text-caption text-ink-muted touch:text-caption-touch tv:text-caption-tv'

// A box or a circle at rest: the `outline` edge (the strong one in TV) on `tonal`; chosen it fills
// with `surface-inverse` (clear, never the accent), the mark in `ink-inverse`.
export const CHOICE_BOX =
  'box-border size-choice-box flex-none border border-solid border-outline bg-tonal touch:size-choice-box-touch tv:size-choice-box-tv tv:border-strong'
// Chosen (`data-state` on the row: `on`, or `mixed` for a Checkbox).
export const CHOICE_ON =
  'group-data-[state=mixed]/choice:border-surface-inverse group-data-[state=mixed]/choice:bg-surface-inverse group-data-[state=on]/choice:border-surface-inverse group-data-[state=on]/choice:bg-surface-inverse'
