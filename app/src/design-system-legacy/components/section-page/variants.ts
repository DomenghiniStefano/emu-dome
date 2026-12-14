import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// How wide a section page's blocks grow: each direct child is held to it (the page itself fills
// its place, so its scrollbar stays at the window's edge).
export const SectionWidth = {
  // No limit (Saves, a controller's remap pages, E05).
  Full: 'full',
  // A settings page (`page`, 920).
  Page: 'page',
  // A game's details (`page-md`, 1040).
  Medium: 'medium',
  // Controls' overview (`page-wide`, 1180).
  Wide: 'wide',
} as const
export type SectionWidth = (typeof SectionWidth)[keyof typeof SectionWidth]

export const sectionPageVariants = cva(
  'flex min-w-legacy-0 flex-col gap-legacy-section-gap px-legacy-section-x pt-legacy-section-top pb-legacy-section-bottom touch:gap-legacy-section-touch touch:p-legacy-section-touch',
  {
    variants: {
      width: {
        [SectionWidth.Full]: '',
        [SectionWidth.Page]: '*:w-full *:max-w-legacy-page',
        [SectionWidth.Medium]: '*:w-full *:max-w-legacy-page-md',
        [SectionWidth.Wide]: '*:w-full *:max-w-legacy-page-wide',
      },
      // A page that scrolls itself (it fills the rest of its row); without, it grows with its
      // content inside a scroller of its parent (a game's details, under the hero).
      scroll: {
        true: 'min-h-legacy-0 flex-1 overflow-y-auto tv:[scrollbar-width:none]',
        false: '',
      },
    },
    defaultVariants: { width: SectionWidth.Full, scroll: true },
  },
)
export type SectionPageVariants = VariantProps<typeof sectionPageVariants>
