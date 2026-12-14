import { FieldBoxKind, fieldBoxVariants } from '@/design-system/components/fieldBox'
import { cn } from '@/design-system/lib/cn'

// What a text field holds (Kit «Input»): the Kit has one field; these are its two forms.
export const InputType = {
  // A name, a path, a number: under a Field's label, the `outline` edge.
  Text: 'text',
  // Searching the list beside it (the old SearchField): the lens first, a pill with no edge; named
  // by its placeholder (`aria-label`), «Cancella» inside while it holds text, Esc empties it too.
  Search: 'search',
} as const
export type InputType = (typeof InputType)[keyof typeof InputType]

// The native input inside the box: it takes the rest of the row and the box's text; no edge or
// fill of its own (bundle.css `.ed-input__el`). Chromium's own clear button is hidden: the field
// draws its InputAction.
export const INPUT_EL =
  'h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-inherit text-inherit outline-none search-cancel-none placeholder:text-ink-muted disabled:cursor-not-allowed'

// The box while its input is unavailable (`disabled`, a form's field: PATTERNS «Non disponibile»).
export const INPUT_DISABLED = 'has-disabled:cursor-not-allowed has-disabled:opacity-disabled'

// An action inside the field (bundle.css `.ed-input__action`): not a Button, a round target with no
// fill, 24 · 40 · 56, its icon 16 · 20 · 24, `ink-muted` to `ink` with the hover veil under the
// pointer; on the phone a target of 48. Pushed to the end of the row. Unavailable at
// `opacity-disabled`, no pointer.
export const INPUT_ACTION =
  'relative ml-auto grid size-ia flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-ink-muted touch-target pointer-hover:bg-state-hover pointer-hover:text-ink aria-disabled:pointer-events-none aria-disabled:cursor-default aria-disabled:opacity-disabled touch:size-ia-touch tv:size-ia-tv'

export const INPUT_ACTION_ICON = 'icon size-icon-sm touch:size-icon tv:size-icon-lg'

// The search in the top bar (InputTrigger, `ed-input--trigger`): the search's pill, 12 · 16 · 24 in,
// the placeholder in `ink-muted`; `ink-muted` edge under the pointer and on the keyboard's or the
// controller's focus, as a Control field.
export const INPUT_TRIGGER = cn(
  fieldBoxVariants({ kind: FieldBoxKind.Search }),
  'cursor-pointer px-3 text-ink-muted nav-focus:border-ink-muted pointer-hover:border-ink-muted touch:px-4 tv:px-6',
)
// Its placeholder takes the rest of the row, cut with an ellipsis.
export const INPUT_TRIGGER_TEXT = 'min-w-0 flex-1 truncate'
