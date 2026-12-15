import { cva } from 'class-variance-authority'
import { KbdShape } from '@/design-system/components/kbd'

// Kit «TesterCard» (DS v2.1): the controller's test beside the key table, a Card (`ed-card
// ed-tester`) 288 · the phone's width · 560 wide. It holds the focus while the test runs, so a
// mouse or a keyboard ends it by moving the focus out.
export const TESTER = 'w-tester gap-3 touch:w-full tv:w-tester-tv'
// «Prova i pulsanti», in `overline` (an alias of `subhead`).
export const TESTER_TITLE =
  'm-0 text-subhead text-ink-muted touch:text-subhead-touch tv:text-subhead-tv'
// What to press while a CaptureField listens.
export const TESTER_PROMPT = 'm-0 text-body touch:text-body-touch tv:text-body-tv'
// The keys in four columns, read left to right: shoulders, d-pad, faces, system and sticks.
export const TESTER_KEYS = 'grid grid-cols-4 justify-items-center gap-2 tv:gap-3'

// A key: a Kbd in its shape, larger (28 · 36 · 48: it points, it is not touched), its name in
// `label`; a shoulder at least 1.75 times as wide. Held: the `selected` veil with `on-selected` text
// (DS v2.1), never the accent.
export const testerKeyVariants = cva(
  'h-tester-key min-w-tester-key text-label touch:h-tester-key-touch touch:min-w-tester-key-touch touch:text-label-touch tv:h-tester-key-tv tv:min-w-tester-key-tv tv:text-label-tv motion-ok:transition-[background-color,color] motion-ok:duration-fast motion-ok:ease-out',
  {
    variants: {
      shape: {
        [KbdShape.Key]: '',
        [KbdShape.Face]: 'w-tester-key touch:w-tester-key-touch tv:w-tester-key-tv',
        [KbdShape.Shoulder]:
          'min-w-tester-shoulder touch:min-w-tester-shoulder-touch tv:min-w-tester-shoulder-tv',
        [KbdShape.Dpad]: 'w-tester-key touch:w-tester-key-touch tv:w-tester-key-tv',
      },
      down: {
        true: 'border-transparent bg-selected text-on-selected',
        false: '',
      },
    },
    defaultVariants: { shape: KbdShape.Key, down: false },
  },
)
// The d-pad's arrow, the density's small icon (16 · 20 · 24).
export const TESTER_ICON = 'icon size-icon-sm touch:size-icon tv:size-icon-lg'

// The last press, in `caption`; the names in `ink`, at the label's weight.
export const TESTER_STATUS =
  'm-0 text-caption text-ink-muted touch:text-caption-touch tv:text-caption-tv'
export const TESTER_NAME = 'font-medium text-ink'
// The press told to a screen reader, half a second after the last one.
export const TESTER_ANNOUNCE = 'sr-only'
