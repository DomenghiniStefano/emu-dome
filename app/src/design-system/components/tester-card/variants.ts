import { cva } from 'class-variance-authority'
import { KbdShape } from '@/design-system/components/kbd'

// Kit «TesterCard» (DS v2.1): the controller's test beside the key table, a Card (`ed-card
// ed-tester`) `--d-tester-w` wide (288 · the phone's width · 560, tokens/density.css). It holds the
// focus while the test runs, so a mouse or a keyboard ends it by moving the focus out.
// `relative`: the card holds its own visually hidden status line, which would otherwise take the
// page's positioned ancestor and stretch a scroller outside the page.
export const TESTER = 'relative w-(--d-tester-w) gap-3'
// «Prova i pulsanti», in `overline` (an alias of `subhead`).
export const TESTER_TITLE =
  'm-0 text-(length:--d-subhead-fs) leading-(--d-subhead-lh) font-medium text-ink-muted'
// What to press while a CaptureField listens.
export const TESTER_PROMPT =
  'm-0 text-(length:--d-body-fs) leading-(--d-body-lh) font-normal tv:font-book'
// The keys in four columns, read left to right: shoulders, d-pad, faces, system and sticks. They set
// their own `--d-tag-h` (28 · 36 · 48, tokens/density.css), as bundle.css does.
export const TESTER_KEYS = 'grid grid-cols-4 justify-items-center gap-2 tv:gap-3'

// A key: a Kbd in its shape, `--d-tag-h` tall (it points, it is not touched; the Kbd reads the
// keys' own value), its name in `label`; a shoulder at least 1.75 times as wide. Held: the
// `selected` veil with `on-selected` text (DS v2.1), never the accent. The size is the label's, the
// line the Kbd's own `leading-none` (bundle.css 195: 764 changes the size only), written again here
// because tailwind-merge drops a line height before a font size.
export const testerKeyVariants = cva(
  'text-(length:--d-label-fs) leading-none font-medium motion-ok:transition-[background-color,color] motion-ok:duration-fast motion-ok:ease-out',
  {
    variants: {
      shape: {
        [KbdShape.Key]: '',
        [KbdShape.Face]: '',
        [KbdShape.Shoulder]: 'min-w-(--d-tester-shoulder-w)',
        [KbdShape.Dpad]: '',
      },
      down: {
        true: 'border-transparent bg-selected text-on-selected',
        false: '',
      },
    },
    defaultVariants: { shape: KbdShape.Key, down: false },
  },
)
// The d-pad's arrow, the density's small icon (`--d-icon`, 16 · 20 · 24).
export const TESTER_ICON = 'icon size-(--d-icon)'

// The last press, in `caption`; the names in `ink`, at the label's weight. 400 in TV too: bundle.css
// 768 sets no weight and `.ed-tester__status` is not in the TV 500 list (1640).
export const TESTER_STATUS =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
export const TESTER_NAME = 'font-medium text-ink'
// The press told to a screen reader, half a second after the last one.
export const TESTER_ANNOUNCE = 'sr-only'
