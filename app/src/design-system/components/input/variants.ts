import { FieldBoxKind, fieldBoxVariants } from '@/design-system/components/fieldBox'
import { cn } from '@/design-system/lib/cn'

// What a text field holds (Kit «Input»): the Kit has one field; these are its two forms.
export const InputType = {
  // A name, a path, a number: under a Field's label, the `outline` edge.
  Text: 'text',
  // Searching the list beside it (the old SearchField): the lens first, a pill with no edge; named
  // by its placeholder (`aria-label`), «Cancella» inside while it holds text, Esc empties it too.
  Search: 'search',
  // Ridisegno 11: the search everywhere's field (`ed-input--palette`, CommandPalette only): a
  // search, large and without an edge or a ring (the active result carries the only one); Esc
  // goes to the palette, which closes.
  Palette: 'palette',
} as const
export type InputType = (typeof InputType)[keyof typeof InputType]

// The native input inside the box: it takes the rest of the row and the box's text; no edge or
// fill of its own (bundle.css `.ed-input__el`). Chromium's own clear button is hidden: the field
// draws its InputAction.
export const INPUT_EL =
  'h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-inherit text-inherit outline-none search-cancel-none placeholder:text-ink-muted disabled:cursor-not-allowed'

// Ridisegno 11: the palette's box (bundle.css `.ed-input--palette`): a large control tall, the
// label's size on the body's line, 16 · 16 · 24 in; the lens the solo icon. As the Kit renders
// it after cascade: the field's `tonal` fill (1438) and a text field's `outline` edge (1439, which
// outweighs 1191's line colour), square against the panel's edge (1191); on the phone, beside
// «Chiudi la ricerca», no edge and the field's radius (1220, 1438).
export const INPUT_PALETTE =
  'h-(--d-ctl-lg) flex-1 rounded-none border-outline bg-tonal px-(--d-pad-x) text-(length:--d-label-fs) leading-(--d-body-lh) touch:rounded-(--d-r-field) touch:border-0'
export const INPUT_PALETTE_ICON = 'icon size-(--d-icon-solo) text-ink-muted'

// The box while its input is unavailable (`disabled`, a form's field: PATTERNS «Non disponibile»).
export const INPUT_DISABLED = 'has-disabled:cursor-not-allowed has-disabled:opacity-disabled'

// Ridisegno 2 · 03: TextArea is `ed-input--multiline` (bundle.css additions): at least 96 · 128 ·
// 200 tall, 12 · 12 · 16 above and under the text, the side padding of the density.
export const TEXTAREA = 'h-auto items-stretch py-(--d-multiline-py)'
// Its <textarea>: the box's text, no edge or fill of its own, as tall as its text from the box's
// least height, resized only in height.
export const TEXTAREA_EL =
  'min-h-(--d-multiline-min) min-w-0 flex-1 resize-y border-0 bg-transparent p-0 text-inherit outline-none field-sizing-content placeholder:text-ink-muted disabled:cursor-not-allowed'
// The box's font, or `ed-input--code`: a cheat's code (`ed-code`, utilities.css).
export const TEXTAREA_TEXT = 'font-inherit'
export const TEXTAREA_CODE = 'ed-code'

// Ridisegno 2 · 03: `ed-input--search` (bundle.css additions): 16 at each side, 12 between the lens
// and the text; a large control tall (48 on the phone, the lens 20); while focused it lifts to
// `surface-high` (the ring is `data-ring="field"`'s; on the phone inside the edge, focus.css).
export const INPUT_SEARCH =
  'h-(--d-ctl-lg) flex-none gap-3 px-4 has-focus:bg-surface-high touch:h-(--size-target-touch)'

// An action inside the field (bundle.css `.ed-input__action`): not a Button, a round target with no
// fill, 24 · 40 · 56, its icon 16 · 20 · 24, `ink-muted` to `ink` with the hover veil under the
// pointer; on the phone a target of 48. Pushed to the end of the row. Unavailable at
// `opacity-disabled`, no pointer.
export const INPUT_ACTION =
  'relative ml-auto grid size-(--d-ia) flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-ink-muted touch-target pointer-hover:bg-state-hover pointer-hover:text-ink aria-disabled:pointer-events-none aria-disabled:cursor-default aria-disabled:opacity-disabled'

export const INPUT_ACTION_ICON = 'icon size-(--d-icon)'

// The search in the top bar (InputTrigger, `ed-input--trigger`): the search's pill, 12 · 16 · 24 in,
// the placeholder in `ink-muted`; `ink-muted` edge under the pointer and on the keyboard's or the
// controller's focus, as a Control field.
export const INPUT_TRIGGER = cn(
  fieldBoxVariants({ kind: FieldBoxKind.Search }),
  'cursor-pointer px-(--d-pad-x-sm) text-ink-muted nav-focus:border-ink-muted pointer-hover:border-ink-muted',
  // Ridisegno 11: in the AppShell's top bar 400 × 36 on `tonal`, centred (bundle.css 1366, 1492).
  'in-shell-bar:col-start-2 in-shell-bar:h-shell-search-h in-shell-bar:w-shell-search in-shell-bar:max-w-full in-shell-bar:bg-tonal',
)
// Its placeholder takes the rest of the row, cut with an ellipsis.
export const INPUT_TRIGGER_TEXT = 'min-w-0 flex-1 truncate'
