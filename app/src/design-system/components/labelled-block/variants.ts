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
