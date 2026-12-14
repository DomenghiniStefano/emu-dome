import { cva } from 'class-variance-authority'

export const TabsSize = {
  // A section's tabs (ControlsView: `tab`).
  Default: 'default',
  // The game details' tabs (GameDetails: `tab-lg`), underlined everywhere (owner, #120). On the
  // phone the touch target's height, and the tabs share the row's width: three fit at 360 px.
  Large: 'large',
} as const
export type TabsSize = (typeof TabsSize)[keyof typeof TabsSize]

// The active tab is ink with an accent-text underline drawn inside (`shadow-legacy-tab`), the others
// ink-muted until hovered (GameDetails, ControlsView `.tab`).
export const tabsTriggerVariants = cva(
  'shrink-0 cursor-pointer border-0 bg-transparent px-legacy-10 font-legacy-sans text-legacy-label whitespace-nowrap text-legacy-ink-muted hover:text-legacy-ink data-[state=active]:text-legacy-ink data-[state=active]:shadow-legacy-tab disabled:cursor-not-allowed',
  {
    variants: {
      size: {
        [TabsSize.Default]: 'h-legacy-tab',
        [TabsSize.Large]:
          'h-legacy-tab-lg touch:h-legacy-touch touch:min-w-legacy-0 touch:flex-1 touch:px-legacy-4',
      },
    },
    defaultVariants: { size: TabsSize.Default },
  },
)
