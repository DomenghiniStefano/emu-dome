// Kit «QuickSettings»: the settings inside the quick menu («Schermi e immagine»), one tile each.

// The grid: columns of at least 176 on the desktop, one per row on the phone and in TV (1085,
// 1098-1100); 8 apart, 16 in TV (1035).
export const QSET = 'grid grid-cols-qset gap-(--d-qset-gap)'

// A tile on the ink veil, radius 8, padding 8 12, 4 between its lines (1086). In TV the name and
// the origin on the left, the stepper of 400 on the right, 12 · 24 apart, padding 12 16 (1034,
// 1101, 1102); the ring on the whole tile (styles/focus.css).
export const QSET_ITEM =
  'flex min-w-0 flex-col gap-x-(--d-qset-item-gap-x) gap-y-(--d-qset-item-gap-y) rounded-sm bg-ink-veil px-(--d-qset-item-pad-x) py-(--d-qset-item-pad-y) font-sans tv:grid tv:grid-cols-qset-item-tv tv:items-center'
// The name: caption, `ink-muted`, at the weight it inherits (1087 sets only the size).
export const QSET_NAME =
  'm-0 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
// ‹ value › (1088-1090); locked: the value alone in `ink-muted`, as tall as a small control (1094).
// In TV the right column, over both lines (1102).
export const QSET_STEPPER =
  'grid grid-cols-stepper items-center gap-1 rounded-sm tv:col-start-2 tv:row-span-2 tv:row-start-1'
// Locked: no arrows, the value still in the middle column, where the arrows' value sits.
export const QSET_STEPPER_LOCKED = 'min-h-(--d-ctl-sm) text-ink-muted *:col-start-2'
export const QSET_VALUE =
  'truncate text-center text-(length:--d-label-fs) leading-(--d-label-lh) font-medium'
// Where the value comes from (1093); locked, the lock and why, on as many lines as it needs (1096,
// 1097).
export const QSET_ORIGIN =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
export const QSET_ORIGIN_LOCKED = 'flex items-start gap-1'
export const QSET_LOCK = 'icon size-(--d-icon) flex-none'
// «In prova»: the setting's «Modificato» mark, 4 before the origin (1095).
export const QSET_MARK = 'mr-1'
