import { cva } from 'class-variance-authority'

// Kit «BindingRow» (DS v2): the assignment of one button, a setting row (`ed-setting`) with a
// CaptureField in its control, in a group of rows (`ed-list`). The rows keep the key beside the name
// in every density, in one column for the whole group (`--d-bind-w`); `under` puts it under the name
// on the phone (the Shortcuts, whose names are sentences: `ed-bind-under`).

// The group: a List with the rows' context (`group/binds`, `data-under`).
export const BINDING_GROUP = 'group/binds'

// The column names over the group (`ed-bind-head`), in `overline`, the second one over the fields'
// content: the column's width, moved in by the field's padding and edge. Not under the phone's
// `under` group. The Kit's two pairs: the game's keys («Nel gioco · Sul controller») and the
// shortcuts («Azione · Tasto»).
export const BindingHeadKind = {
  Game: 'game',
  Shortcuts: 'shortcuts',
} as const
export type BindingHeadKind = (typeof BindingHeadKind)[keyof typeof BindingHeadKind]

export const BINDING_HEAD =
  'box-border flex min-h-control-sm items-center justify-between gap-6 border-b border-outline-variant px-4 py-1 font-sans text-subhead text-ink-muted touch:min-h-control-sm-touch touch:text-subhead-touch touch:group-data-[under=true]/binds:hidden tv:min-h-control-sm-tv tv:px-8 tv:text-subhead-tv'
export const BINDING_HEAD_KEY = 'w-(--d-bind-w) border-l border-transparent pl-3 touch:pl-4 tv:pl-6'

// One row and the Banner under it: the separator between two rows of the list (from the row's
// padding to its right edge), none under a row whose Banner is open (bundle.css
// `.ed-list > .ed-setting + .ed-setting`, the Banner between them). A keyboard-only row is not
// there in TV.
export const bindingVariants = cva(
  'group/bind relative before:absolute before:top-0 before:right-0 before:left-4 before:hidden before:border-t before:border-outline-variant tv:before:left-8 [[data-slot=ed-list]>[data-slot=ed-bind]+&]:before:block [[data-slot=ed-bind]:has(>[data-slot=ed-bind-resolve])+&]:before:hidden',
  {
    variants: {
      fixed: { true: 'tv:hidden', false: '' },
    },
    defaultVariants: { fixed: false },
  },
)

// The row (`ed-setting`): the SettingRow's sizes (44 · 56 · 96, padding 10 × 16 · 12 × 16 ·
// 20 × 32), name and key 24 apart, 12 on the phone (bundle.css 1581). In TV the row is the focus'
// unit: `surface-bright` and the ring on the whole row, inside it, and none on its CaptureField
// (styles/focus.css, Ridisegno 08).
export const BINDING_ROW =
  'box-border flex min-h-row-min items-start gap-x-6 gap-y-3 px-4 py-2.5 font-sans text-ink touch:min-h-row-min-touch touch:gap-x-3 touch:py-3 touch:group-data-[under=true]/binds:flex-col touch:group-data-[under=true]/binds:items-stretch tv:min-h-row-min-tv tv:rounded-sm tv:px-8 tv:py-5 tv:has-nav-focus:bg-surface-bright tv:has-nav-focus:outline-solid tv:has-nav-focus:outline-ring-tv tv:has-nav-focus:-outline-offset-ring-tv tv:has-nav-focus:outline-focus-ring'

// The name's column: centred on the control, at the top when a line goes under the name (the
// cancel hint, «Ripristina», the warning).
export const bindingTextVariants = cva(
  'flex min-w-0 flex-1 flex-col gap-0.5 touch:group-data-[under=true]/binds:self-stretch',
  {
    variants: {
      top: { true: 'self-start', false: 'self-center' },
    },
    defaultVariants: { top: false },
  },
)
export const BINDING_TITLE_ROW = 'flex flex-wrap items-baseline gap-x-2 gap-y-1'
// The name: `label` at 400 (TV 450); unavailable at `opacity-disabled`, its Badge at full.
export const BINDING_TITLE =
  'text-label font-normal touch:text-label-touch tv:text-label-tv tv:font-book group-data-[soon=true]/bind:opacity-disabled'
export const BINDING_BADGE = 'self-center'
// «Modificato»: the accent's text after a dot, the one accent of the row.
export const BINDING_MARK =
  'inline-flex items-center gap-1.5 text-caption font-medium text-accent-text before:size-choice-dot before:rounded-full before:bg-current touch:text-caption-touch touch:before:size-choice-dot-touch tv:text-caption-tv tv:before:size-choice-dot-tv'
// The line under the name: how to cancel the listening, or «Ripristina».
export const BINDING_ORIGIN =
  'flex flex-wrap items-center gap-1 text-caption text-ink-muted touch:text-caption-touch tv:text-caption-tv'
// «Ripristina» as small as the line it sits in, its words lined up with the name, at the label's
// weight (bundle.css 662 changes only the size).
export const BINDING_RESET =
  '-ml-1 h-auto px-1 text-caption font-medium touch:h-auto touch:px-1 touch:text-caption-touch tv:h-auto tv:px-1 tv:text-caption-tv'

// The control's column: at least as tall as a name and its line, never shrunk; on the phone's
// `under` group the field's full width.
export const BINDING_CONTROL =
  'flex min-h-(--d-setting-control-min) flex-none items-center gap-2 touch:group-data-[under=true]/binds:min-h-0 group-data-[soon=true]/bind:opacity-disabled'
export const BINDING_CAPTURE =
  'w-(--d-bind-w) aria-disabled:cursor-not-allowed touch:group-data-[under=true]/binds:w-full'
// A key's position after it («a destra»), back by half the field's gap.
export const BINDING_WHERE =
  'ml-(--d-capture-hint-pull) text-caption text-ink-muted touch:text-caption-touch tv:text-caption-tv'
// A keyboard-only key (`ed-bind-fixed`): read in the column, lined up with the fields' content.
export const BINDING_FIXED =
  'box-border flex w-(--d-bind-w) items-center gap-1.5 border-x border-transparent px-3 text-caption text-ink-muted touch:gap-2 touch:px-4 touch:text-caption-touch tv:gap-3 tv:px-6 tv:text-caption-tv'

// The Banner for a key another row uses (`ed-bind-resolve`): in the group, under its row.
export const BINDING_RESOLVE = 'px-4 pb-4 tv:px-8 tv:pb-8'

// The one announcement while listening, for a screen reader only.
export const BINDING_ANNOUNCE = 'sr-only'
