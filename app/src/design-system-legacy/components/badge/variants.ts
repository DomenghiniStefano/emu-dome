import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// A short status beside a name. The variant is its colour (what it says), the size its shape.
export const BadgeVariant = {
  // A fact («Più recente», «Solo su questo computer»): raised fill, muted ink. Never the accent:
  // a badge does not choose for the user.
  Neutral: 'neutral',
  // A problem («Salvataggio illeggibile»).
  Warning: 'warning',
  // Something not here yet or reserved («In arrivo», «Con Nintendo DS»): a dashed edge, no fill.
  // The edge is an inset outline: a border made it 2px taller than the other tags beside it.
  Reserved: 'reserved',
  // A good state («In uso» on the controller in use).
  Success: 'success',
  // A value shown quietly beside a control (a setting's chosen file, «Nessun file scelto»).
  Quiet: 'quiet',
  // How many things wait for the user (the bell's unread notifications, X03): the accent fill,
  // the owner's choice on the mockup of 2026-11-21, with the accent's own text on it.
  Count: 'count',
} as const
export type BadgeVariant = (typeof BadgeVariant)[keyof typeof BadgeVariant]

export const BadgeSize = {
  // A tag: square corners (`radius-badge`), 11px on a 16px line (`badge`, pending design).
  Tag: 'tag',
  // Once a round pill; since the compact look (owner, 2026-11-22) the same square tag as Tag, so
  // a state has one shape whatever its colour. Kept so callers need no change.
  Pill: 'pill',
  // A count over an icon (BadgeVariant.Count): a 16px round, 10px numbers (`count`, pending).
  Count: 'count',
} as const
export type BadgeSize = (typeof BadgeSize)[keyof typeof BadgeSize]

export const badgeVariants = cva('flex-none whitespace-nowrap', {
  variants: {
    variant: {
      [BadgeVariant.Neutral]: 'bg-legacy-surface-raised font-legacy-medium text-legacy-ink-muted',
      [BadgeVariant.Warning]: 'bg-legacy-warning-soft text-legacy-warning',
      [BadgeVariant.Reserved]:
        'outline outline-offset-legacy-inset outline-legacy-line-strong outline-dashed font-legacy-medium text-legacy-ink-muted',
      [BadgeVariant.Success]: 'bg-legacy-success-soft font-legacy-semibold text-legacy-success',
      [BadgeVariant.Quiet]: 'bg-legacy-surface-hover text-legacy-ink-muted',
      [BadgeVariant.Count]: 'bg-legacy-accent text-legacy-on-accent',
    },
    size: {
      [BadgeSize.Tag]: 'rounded-legacy-badge px-legacy-6 text-legacy-badge',
      [BadgeSize.Pill]: 'rounded-legacy-badge px-legacy-6 text-legacy-badge',
      [BadgeSize.Count]:
        'grid h-legacy-16 min-w-legacy-16 place-items-center rounded-full px-legacy-4 text-legacy-count',
    },
  },
  defaultVariants: { variant: BadgeVariant.Neutral, size: BadgeSize.Tag },
})
export type BadgeVariants = VariantProps<typeof badgeVariants>
