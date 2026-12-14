import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Where the keys' hints sit (Kit «ButtonBar»). The screen decides whether to show it, by the device
// in use (the last key pressed): the component never hides itself.
export const ButtonBarForm = {
  // In a row among other controls: the quick menu's foot, the search's foot.
  Row: 'row',
  // At the bottom of a screen, right-aligned, a large control tall: every screen of the app and the
  // quick menu in TV.
  Bar: 'bar',
  // TV, over the paused game with the quick menu open: at the bottom of the screen inside
  // `layout-margin-y-tv`, under the menu, which leaves its room.
  Overlay: 'overlay',
  // One under the other, left-aligned, in a narrow column (the cover's Dialog in TV).
  Stack: 'stack',
} as const
export type ButtonBarForm = (typeof ButtonBarForm)[keyof typeof ButtonBarForm]

// bundle.css `.ed-hints*` (no edge in TV, v2): hints 20 apart, 8 between lines (TV 32 and 16).
// Over a veil (`onScrim`: a Dialog in TV, the search) its words go to `ink`, which the veil would dim
// in `ink-muted` (BUTTON_HINT, by `data-on-scrim`), and the bar stands above the veil; the Overlay
// keeps its own place and layer, `z-toast` (bundle.css: `.ed-hints--overlay` wins).
export const buttonBarVariants = cva(
  'flex flex-wrap items-center gap-x-5 gap-y-2 font-sans select-none tv:gap-x-8 tv:gap-y-4',
  {
    variants: {
      form: {
        [ButtonBarForm.Row]: '',
        [ButtonBarForm.Bar]:
          'min-h-control-lg justify-end px-layout-margin touch:min-h-control-lg-touch tv:min-h-control-lg-tv tv:px-layout-margin-tv',
        [ButtonBarForm.Overlay]:
          'absolute inset-x-0 bottom-layout-margin-y-tv z-toast min-h-control-lg justify-end px-layout-margin touch:min-h-control-lg-touch tv:min-h-control-lg-tv tv:px-layout-margin-tv',
        // The column keeps TV's 16 between hints.
        [ButtonBarForm.Stack]: 'flex-col items-start gap-2',
      },
      onScrim: {
        true: '',
        false: '',
      },
    },
    compoundVariants: [
      {
        form: [ButtonBarForm.Row, ButtonBarForm.Bar, ButtonBarForm.Stack],
        onScrim: true,
        class: 'relative z-hints-scrim',
      },
    ],
    defaultVariants: { form: ButtonBarForm.Bar, onScrim: false },
  },
)
export type ButtonBarVariants = VariantProps<typeof buttonBarVariants>

/** A hint: the key (Kbd, `ink`), then what it does in the density's `caption`, `ink-muted` (TV
 * 500); `ink` over a veil. */
export const BUTTON_HINT =
  'inline-flex items-center gap-2 text-caption whitespace-nowrap text-ink-muted touch:text-caption-touch tv:text-caption-tv in-data-[on-scrim]:text-ink'
