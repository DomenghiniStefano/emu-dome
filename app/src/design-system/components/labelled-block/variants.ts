// Kit «LabelledBlock» (`section.ed-block`): a block of content with its title above, the head of
// every group in the pages and of the quick menu's sections. Head and content 12 · 12 · 20 apart
// (bundle.css 1402); between blocks, the page's gap (SectionPage).

export const BLOCK = 'flex min-w-0 flex-col gap-(--d-block-in) font-sans'
// The head: the titles on the left, a Link or an aside on the right, baseline-aligned; when there
// is no room the right part goes under. In TV always under: at that size it would weigh more than
// the title.
export const BLOCK_HEAD =
  'flex flex-wrap items-baseline justify-between gap-x-(--d-block-head-gx) gap-y-(--d-block-head-gy) tv:flex-col tv:items-start'
export const BLOCK_TITLES =
  'flex min-w-0 flex-1 basis-block-title flex-col gap-(--d-block-titles-gap) tv:flex-none'
// The title: `heading` 18 · 20 · 32 at 600 (TV 500), `ink`, wrapped evenly (bundle.css 1634-1636).
export const BLOCK_TITLE =
  'm-0 text-(length:--d-heading-fs) leading-(--d-heading-lh) font-semibold text-balance text-ink tv:font-medium'
// The note under the title and the aside on the right: `caption` in `ink-muted`, 400 in TV too
// (bundle.css 1142).
export const BLOCK_NOTE =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
export const BLOCK_ASIDE = `${BLOCK_NOTE} max-w-block-aside flex-none text-right tv:max-w-none tv:text-left`
// Without a head: the title for the screen reader only (`ed-sr`).
export const BLOCK_SR_TITLE = 'sr-only'
// A Link on the right takes the caption's size (bundle.css 1144).
export const BLOCK_LINK = 'text-(length:--d-caption-fs) leading-(--d-caption-lh)'

// Ridisegno 2 · 03 (bundle.css additions). `ed-block__actions`: actions in the block's head, at its
// end, 8 apart; with them the head centres its parts (in TV too, on one row). An icon button (named
// by `aria-label`) 36 · 44 · 36 (the head's own size, not the Button's), also as a Popover's
// trigger (inside its `ed-popover-anchor`, a `contents` box: «Ordina e filtra»); never deeper (the
// carousel's arrows keep their own size).
export const BLOCK_HEAD_ACTIONS = 'items-center tv:flex-row tv:items-center'
export const BLOCK_ACTIONS =
  'ml-auto flex flex-none items-center gap-2 [&>[data-slot=ed-btn][aria-label]]:size-(--d-block-action) [&>[data-slot=ed-popover-anchor]>[data-slot=ed-btn][aria-label]]:size-(--d-block-action)'
// `ed-block__sub` + `ed-block__subtitle`: a part inside a block, an h3 with its note, 12 (TV 20)
// under what comes before; the subtitle the label's size at 600 (TV 500).
export const BLOCK_SUB = 'mt-(--d-block-sub-mt) flex flex-col gap-0.5'
export const BLOCK_SUBTITLE =
  'm-0 font-sans text-(length:--d-label-fs) leading-(--d-label-lh) font-semibold text-ink tv:font-medium'
// `ed-note` (+ `--warning`): a one-line notice (a cheat can spoil the save): the caption in
// `ink-muted`, its icon 16 (TV 24) on the first line, `warning` for a warning.
export const NOTE =
  'm-0 flex items-start gap-2 font-sans text-(length:--d-caption-fs) leading-(--d-caption-lh) text-ink-muted'
export const NOTE_ICON =
  'icon mt-(--d-note-icon-top) size-(--d-note-icon) flex-none text-ink-muted data-warning:text-warning'
// `ed-preview`: the preview beside a page's settings (Schermi, an image), still while the page
// scrolls: `surface`, the card's radius, 12 in, 8 between its parts; the shot 3 : 2 on the
// letterbox, pixels kept whole.
export const PREVIEW =
  'sticky top-0 flex flex-col gap-2 rounded-(--d-r-card) bg-surface p-3 font-sans'
export const PREVIEW_TITLE =
  'm-0 text-(length:--d-label-fs) leading-(--d-label-lh) font-semibold text-ink'
export const PREVIEW_SHOT =
  'relative aspect-3/2 overflow-hidden rounded-(--d-preview-shot-r) bg-letterbox'
export const PREVIEW_IMG = 'block size-full object-cover pixelated'
export const PREVIEW_NOTE =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) text-ink-muted *:[b]:font-semibold *:[b]:text-ink'
