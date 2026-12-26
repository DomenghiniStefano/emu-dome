import { cva } from 'class-variance-authority'

// Kit «TouchControls» (DS v2): the touch controls over the game, on the phone. Drawn only: where
// each one goes, what a touch presses and the input stay in components/touch (padGeometry.ts,
// touchPress.ts, touchLayout.ts). Sizes, letters and opacities are the component's own `--pk-*`
// (tokens/density.css), the same in every density and every theme (the pad sits over the game).

// The two styles (`touch.tskin`), set once on the pad (`data-pad`): the pad's `--pk-fill`,
// `--pk-edge` and `--pk-held` change with it, as bundle.css's `.ed-pad` / `.ed-pad--outline` do.
export const PadStyle = {
  // «Fumé» (`ed-pad`): `pad-smoke` fill, `pad-smoke-edge` edge.
  Smoke: 'smoke',
  // «Contorno» (`ed-pad--outline`): no fill, the light `pad-outline-edge` edge.
  Outline: 'outline',
} as const
export type PadStyle = (typeof PadStyle)[keyof typeof PadStyle]

export const PadKeyKind = {
  // A B X Y (`ed-pad__face`): a circle, 48.
  Face: 'face',
  // L, R (`ed-pad__shoulder`): a pill 84 × 36.
  Shoulder: 'shoulder',
  // Select, Start (`ed-pad__system`): a pill 60 × 32.
  System: 'system',
  // The quick menu (`ed-pad__menu`): a circle 36 holding the `menu` glyph, a short text badged on it.
  Menu: 'menu',
} as const
export type PadKeyKind = (typeof PadKeyKind)[keyof typeof PadKeyKind]

// The pad: the letters', arrows' and glyph's colour, inherited by every part; nothing selectable.
export const PAD = 'font-sans text-pad-ink select-none'

// A key: at rest `--pk-opacity`, held (`:active`, or `held` from the screen) the held fill and
// `--pk-opacity-held`: it comes forward, readable under the thumb. No animation: the answer is
// immediate. Shoulders, Select, Start and the menu take the touch on 48 at every density
// (`pad-target`, bundle.css 789).
export const padKeyVariants = cva(
  'relative m-0 grid cursor-pointer touch-none place-items-center rounded-full border-(length:--pk-line) border-solid border-(--pk-edge) bg-(--pk-fill) p-0 text-inherit opacity-(--pk-opacity) active:bg-(--pk-held) active:opacity-(--pk-opacity-held) data-held:bg-(--pk-held) data-held:opacity-(--pk-opacity-held)',
  {
    variants: {
      kind: {
        [PadKeyKind.Face]: 'size-(--pk-face) text-pad-face',
        [PadKeyKind.Shoulder]: 'pad-target h-(--pk-sh-h) w-(--pk-sh-w) text-pad-shoulder',
        [PadKeyKind.System]: 'pad-target h-(--pk-sys-h) w-(--pk-sys-w) text-pad-system',
        [PadKeyKind.Menu]: 'pad-target size-(--pk-menu) text-pad-system',
      },
      // The key chosen in the layout editor (`is-focus`): the focus ring.
      chosen: {
        true: 'outline-ring outline-offset-ring outline-focus-ring outline-solid',
        false: '',
      },
    },
    defaultVariants: { kind: PadKeyKind.Face, chosen: false },
  },
)
// The quick menu's glyph, 18.
export const PAD_MENU_ICON = 'icon size-(--pk-menu-icon)'
// Its badge, as a notification count: from the key's centre rightwards and above the glyph, so a
// longer text grows outwards and never covers it.
export const PAD_MENU_BADGE = 'pointer-events-none absolute bottom-3/4 left-1/2'

// The face keys (`.ed-pad__faces`): Nintendo's rhombus, X on top, Y left, A right, B below; with
// two keys (`ed-pad__faces--two`) A up right and B down left. Each key is placed by its `data-key`.
export const padFacesVariants = cva('grid', {
  variants: {
    two: {
      false:
        'grid-cols-pad-faces grid-rows-pad-faces gap-0.5 *:data-[key=A]:col-start-3 *:data-[key=A]:row-start-2 *:data-[key=B]:col-start-2 *:data-[key=B]:row-start-3 *:data-[key=X]:col-start-2 *:data-[key=X]:row-start-1 *:data-[key=Y]:col-start-1 *:data-[key=Y]:row-start-2',
      true: 'grid-cols-pad-faces-two grid-rows-pad-faces-two gap-2 *:data-[key=A]:col-start-2 *:data-[key=A]:row-start-1 *:data-[key=B]:col-start-1 *:data-[key=B]:row-start-2',
    },
  },
  defaultVariants: { two: false },
})

// The cross (`.ed-pad__dpad`): 116, drawn in two passes of one outline (the fill, then the edge
// over the lit arm, so the edge stays whole). Faded as a key; a held arm brings it forward.
export const padDpadVariants = cva('relative size-(--pk-dpad) touch-none', {
  variants: {
    held: { true: 'opacity-(--pk-opacity-held)', false: 'opacity-(--pk-opacity)' },
  },
  defaultVariants: { held: false },
})
export const PAD_DPAD_SVG = 'absolute inset-0 size-full overflow-visible'
export const PAD_CROSS_FILL = 'fill-(--pk-fill) stroke-none'
export const padArmVariants = cva('', {
  variants: {
    held: { true: 'fill-(--pk-held)', false: 'fill-transparent' },
  },
  defaultVariants: { held: false },
})
export const PAD_CROSS_EDGE = 'fill-none stroke-(--pk-edge) stroke-(length:--pk-line)'
export const PAD_ARROW = 'fill-current'

// The Circle Pad (`.ed-pad__stick`): a ring 104 with its knob 56, which follows the finger and
// fills while held.
export const padStickVariants = cva(
  'grid size-(--pk-stick) touch-none place-items-center rounded-full border-(length:--pk-line) border-solid border-(--pk-edge) bg-(--pk-fill)',
  {
    variants: {
      held: { true: 'opacity-(--pk-opacity-held)', false: 'opacity-(--pk-opacity)' },
    },
    defaultVariants: { held: false },
  },
)
export const padKnobVariants = cva(
  'size-(--pk-knob) rounded-full border-(length:--pk-line) border-solid border-(--pk-edge)',
  {
    variants: {
      held: { true: 'bg-(--pk-held)', false: 'bg-(--pk-fill)' },
    },
    defaultVariants: { held: false },
  },
)
