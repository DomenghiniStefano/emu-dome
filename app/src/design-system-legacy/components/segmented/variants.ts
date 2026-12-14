import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export const SegmentedVariant = {
  // One line per segment, wrapping when the choices do not fit (SettingRow `.segments`).
  Default: 'default',
  // The same, every segment semibold (ControlsRemap: «Si applica a», «Disposizione A/B»).
  Strong: 'strong',
  // Equal segments on one row, a name and its value (quick menu speeds, G07). Owner, 2026-11-22
  // («lo stacked è gigantesco»): the two sit on one line, a control high, no longer one over the
  // other; the name keeps the variant's name. On the phone drawn a control high too, the touch
  // minimum taken by an invisible area per segment (as ButtonSize.RowTool). The chosen segment is
  // neutral, raised and in ink, never the accent (the accent is only the main action's: the Cloud
  // section's «Questo dispositivo» / «Su cloud», the quick menu's speeds).
  Stacked: 'stacked',
  // A switch on a toolbar, beside its buttons (the phone library's Lista / Griglia, #29): one
  // row as tall as a control (the touch minimum on the phone, the segments filling it), never
  // wrapping.
  Bar: 'bar',
} as const
export type SegmentedVariant = (typeof SegmentedVariant)[keyof typeof SegmentedVariant]

// Disabled (`data-disabled`, set by Segmented: Reka's root does not): the whole group faded like
// Button and Input (#132).
export const segmentedVariants = cva('data-disabled:opacity-legacy-disabled', {
  variants: {
    variant: {
      [SegmentedVariant.Default]:
        'flex flex-wrap gap-legacy-2 rounded-legacy-control border border-legacy-line bg-legacy-surface-raised p-px',
      [SegmentedVariant.Strong]:
        'flex flex-wrap gap-legacy-2 rounded-legacy-control border border-legacy-line bg-legacy-surface-raised p-px',
      [SegmentedVariant.Stacked]:
        'grid auto-cols-fr grid-flow-col gap-legacy-2 rounded-legacy-control border border-legacy-line bg-legacy-surface-raised p-px',
      [SegmentedVariant.Bar]:
        'flex h-legacy-control flex-none gap-legacy-2 rounded-legacy-control border border-legacy-line bg-legacy-surface-raised p-px touch:h-legacy-touch',
    },
  },
  defaultVariants: { variant: SegmentedVariant.Default },
})

// A segment is one line a control-sm high: a label longer than the group's room is cut with an
// ellipsis (it used to wrap onto a second line spilling out of the 24px box), and the segments
// themselves wrap onto the next row first. Stacked's two words share a baseline in a grid row
// centred in the segment (`place-content-center`): a baseline flex row sat at its top.
export const segmentedItemVariants = cva('', {
  variants: {
    variant: {
      [SegmentedVariant.Default]:
        'h-legacy-control-sm max-w-full cursor-pointer truncate rounded-legacy-badge border-0 bg-transparent px-legacy-8 font-legacy-sans text-legacy-label text-legacy-ink-muted disabled:cursor-not-allowed data-[state=on]:bg-legacy-accent-soft data-[state=on]:font-legacy-semibold data-[state=on]:text-legacy-accent-text',
      [SegmentedVariant.Strong]:
        'h-legacy-control-sm max-w-full cursor-pointer truncate rounded-legacy-badge border-0 bg-transparent px-legacy-8 font-legacy-sans font-legacy-semibold text-legacy-label text-legacy-ink-muted disabled:cursor-not-allowed data-[state=on]:bg-legacy-accent-soft data-[state=on]:font-legacy-semibold data-[state=on]:text-legacy-accent-text',
      [SegmentedVariant.Stacked]:
        'relative grid h-legacy-control min-w-legacy-0 cursor-pointer grid-flow-col place-content-center items-baseline gap-x-legacy-4 rounded-legacy-badge border-0 bg-transparent px-legacy-8 text-legacy-ink-muted disabled:cursor-not-allowed data-[state=on]:bg-legacy-surface-hover data-[state=on]:text-legacy-ink data-[state=on]:shadow-legacy-card touch:items-center touch:before:absolute touch:before:inset-x-legacy-0 touch:before:top-1/2 touch:before:h-legacy-touch touch:before:-translate-y-1/2',
      [SegmentedVariant.Bar]:
        'h-full cursor-pointer rounded-legacy-badge border-0 bg-transparent px-legacy-8 font-legacy-sans text-legacy-label text-legacy-ink-muted disabled:cursor-not-allowed data-[state=on]:bg-legacy-accent-soft data-[state=on]:font-legacy-semibold data-[state=on]:text-legacy-accent-text touch:px-legacy-10',
    },
  },
  defaultVariants: { variant: SegmentedVariant.Default },
})
export type SegmentedVariants = VariantProps<typeof segmentedVariants>
