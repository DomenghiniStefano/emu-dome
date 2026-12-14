import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export const InputVariant = {
  // A text field of its own (SettingRow `.textfield`): 200 wide, a control high, an edge on surface-raised.
  Field: 'field',
  // The same box as wide as its container, the placeholder muted, faded when disabled
  // (GameRenameDialog «Rinomina»).
  Block: 'block',
  // Block for several lines (a <textarea>, `Input`'s `multiline`): the same edge, fill and padding,
  // a control high at least, growing with its text up to five controls, then it scrolls.
  Area: 'area',
  // The bare text inside a box drawn by its container (the search box of Settings, with its
  // icon): no edge, no fill, no outline, taking the room left. The browser's own small padding
  // stays, as it does today.
  Bare: 'bare',
  // Bare in lead's size: the search everywhere's own field (X01), the one line of its panel's top.
  Palette: 'palette',
} as const
export type InputVariant = (typeof InputVariant)[keyof typeof InputVariant]

export const inputVariants = cva(
  'm-legacy-0 font-legacy-sans text-legacy-body text-legacy-ink disabled:cursor-not-allowed',
  {
    variants: {
      variant: {
        [InputVariant.Field]:
          'h-legacy-control w-legacy-field rounded-legacy-control border border-legacy-line-strong bg-legacy-surface-raised px-legacy-field-pad py-legacy-0',
        [InputVariant.Block]:
          'h-legacy-control rounded-legacy-control border border-legacy-line-strong bg-legacy-surface-raised px-legacy-field-pad py-legacy-0 placeholder:text-legacy-ink-muted disabled:opacity-legacy-disabled',
        [InputVariant.Area]:
          'min-h-legacy-control max-h-[calc(var(--spacing-legacy-control)*5)] resize-none rounded-legacy-control border border-legacy-line-strong bg-legacy-surface-raised px-legacy-field-pad py-legacy-4 [field-sizing:content] placeholder:text-legacy-ink-muted disabled:opacity-legacy-disabled',
        [InputVariant.Bare]: 'min-w-legacy-0 flex-1 border-0 bg-transparent outline-none',
        [InputVariant.Palette]:
          'min-w-legacy-0 flex-1 border-0 bg-transparent text-legacy-lead outline-none placeholder:text-legacy-ink-muted',
      },
    },
    defaultVariants: { variant: InputVariant.Field },
  },
)
export type InputVariants = VariantProps<typeof inputVariants>
