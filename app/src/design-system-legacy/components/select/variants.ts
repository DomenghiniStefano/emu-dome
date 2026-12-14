import { cva } from 'class-variance-authority'

export const SelectTriggerVariant = {
  // The field showing the chosen option (SettingSelect `.field`): 200px at least, no wider than
  // its container, a control high, an edge on surface-raised, in the text colour around it; a
  // long value is cut with an ellipsis on its one line (SelectTrigger.vue).
  Field: 'field',
  // The choice inside a sentence or a title (Settings scope bar «Giochi <console> ▾»): no edge and
  // no fill until hovered, in the surrounding text's colour and semibold, 26px high (taller when
  // a narrow title wraps it, never over the line under it) and pulled 3px up and 10px left so its
  // text lines up with the text around it (off the scale: design).
  InTitle: 'inTitle',
} as const
export type SelectTriggerVariant = (typeof SelectTriggerVariant)[keyof typeof SelectTriggerVariant]

// Disabled (a locked setting's list, #132): faded like Input and DateTimeField.
export const selectTriggerVariants = cva(
  'flex cursor-pointer items-center gap-legacy-6 rounded-legacy-control border px-legacy-field-pad text-left font-legacy-sans text-legacy-label enabled:hover:bg-legacy-surface-hover disabled:cursor-not-allowed disabled:opacity-legacy-disabled',
  {
    variants: {
      variant: {
        [SelectTriggerVariant.Field]:
          'h-legacy-control max-w-full min-w-legacy-field border-legacy-line bg-legacy-surface-raised text-inherit',
        [SelectTriggerVariant.InTitle]:
          '-mt-legacy-3 -ml-legacy-10 min-h-legacy-in-title min-w-legacy-0 border-transparent bg-transparent font-legacy-semibold text-inherit',
      },
    },
    defaultVariants: { variant: SelectTriggerVariant.Field },
  },
)
