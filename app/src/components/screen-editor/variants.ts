// The C09 panel's own text lines (frames r07-c09-editor-degli-schermi-d / -l / -p): what the
// design system has no part for inside a PopoverPanel's body. The components draw themselves.

/** How to use the editor, the body's first line: the caption role, muted (frame «field help»). */
export const PANEL_LEAD = 'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) text-ink-muted'
/** A row's name or a value written as words («Sopra», where it is saved): the label role. */
export const PANEL_LABEL =
  'm-0 text-(length:--d-label-fs) leading-(--d-label-lh) font-medium text-ink'
