import { cva } from 'class-variance-authority'

export const TabsSize = {
  // A section's tabs (ControlsView: `tab`).
  Default: 'default',
  // The game details' tabs (GameDetails: `tab-lg`), underlined everywhere (owner, #120). On the
  // phone the touch target's height, and the tabs share the row's width: three fit at 360 px.
  Large: 'large',
} as const
export type TabsSize = (typeof TabsSize)[keyof typeof TabsSize]

// The active tab is ink with an accent-text underline drawn inside (`shadow-tab`), the others
// ink-muted until hovered (GameDetails, ControlsView `.tab`).
export const tabsTriggerVariants = cva(
  'shrink-0 cursor-pointer border-0 bg-transparent px-10 font-sans text-label whitespace-nowrap text-ink-muted hover:text-ink data-[state=active]:text-ink data-[state=active]:shadow-tab disabled:cursor-not-allowed',
  {
    variants: {
      size: {
        [TabsSize.Default]: 'h-tab',
        [TabsSize.Large]: 'h-tab-lg touch:h-touch touch:min-w-0 touch:flex-1 touch:px-4',
      },
    },
    defaultVariants: { size: TabsSize.Default },
  },
)
