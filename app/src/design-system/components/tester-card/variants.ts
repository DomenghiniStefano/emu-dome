import { cva } from 'class-variance-authority'
import { KbdShape } from '@/design-system/components/kbd'

// Kit «TesterCard» (DS v2.1): the controller's test beside the key table, a Card (`ed-card
// ed-tester`) `--d-tester-w` wide (288 · the phone's width · 560, tokens/density.css). It holds the
// focus while the test runs, so a mouse or a keyboard ends it by moving the focus out.
export const TESTER = 'w-(--d-tester-w) gap-3'
// «Prova i pulsanti», in `overline` (an alias of `subhead`).
export const TESTER_TITLE =
  'm-0 text-subhead text-ink-muted touch:text-subhead-touch tv:text-subhead-tv'
// What to press while a CaptureField listens.
export const TESTER_PROMPT = 'm-0 text-body touch:text-body-touch tv:text-body-tv'
// The keys in four columns, read left to right: shoulders, d-pad, faces, system and sticks. They set
// their own `--d-tag-h` (28 · 36 · 48, tokens/density.css), as bundle.css does.
export const TESTER_KEYS = 'grid grid-cols-4 justify-items-center gap-2 tv:gap-3'

// A key: a Kbd in its shape, `--d-tag-h` tall (it points, it is not touched), its name in `label`;
// a shoulder at least 1.75 times as wide. The `touch:` / `tv:` copies only beat the Kbd's own
// density classes (h-tag-touch…), the value is the variable's. Held: the `selected` veil with
// `on-selected` text (DS v2.1), never the accent.
export const testerKeyVariants = cva(
  'h-(--d-tag-h) min-w-(--d-tag-h) text-label touch:h-(--d-tag-h) touch:min-w-(--d-tag-h) touch:text-label-touch tv:h-(--d-tag-h) tv:min-w-(--d-tag-h) tv:text-label-tv motion-ok:transition-[background-color,color] motion-ok:duration-fast motion-ok:ease-out',
  {
    variants: {
      shape: {
        [KbdShape.Key]: '',
        [KbdShape.Face]: 'w-(--d-tag-h) touch:w-(--d-tag-h) tv:w-(--d-tag-h)',
        [KbdShape.Shoulder]:
          'min-w-(--d-tester-shoulder-w) touch:min-w-(--d-tester-shoulder-w) tv:min-w-(--d-tester-shoulder-w)',
        [KbdShape.Dpad]: 'w-(--d-tag-h) touch:w-(--d-tag-h) tv:w-(--d-tag-h)',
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

// The last press, in `caption`; the names in `ink`, at the label's weight.
export const TESTER_STATUS =
  'm-0 text-caption text-ink-muted touch:text-caption-touch tv:text-caption-tv'
export const TESTER_NAME = 'font-medium text-ink'
// The press told to a screen reader, half a second after the last one.
export const TESTER_ANNOUNCE = 'sr-only'
