import { cva } from 'class-variance-authority'

// Kit «TouchControls» (DS v2): the touch controls over the game, on the phone. Drawn only: where
// each one goes, what a touch presses and the input stay in components/touch (padGeometry.ts,
// touchPress.ts, touchLayout.ts). Sizes, letters and opacities are the component's, the same in
// every density and every theme (the pad sits over the game, not over the app).

// The two styles (`touch.tskin`), set once on the pad (`data-pad`), read by every part through
// `in-data-[pad=…]:` (bundle.css `.ed-pad` / `.ed-pad--outline`, container rules).
export const PadStyle = {
  // «Fumé»: `pad-smoke` fill, `pad-smoke-edge` edge.
  Smoke: 'smoke',
  // «Contorno»: no fill, the light `pad-outline-edge` edge.
  Outline: 'outline',
} as const
export type PadStyle = (typeof PadStyle)[keyof typeof PadStyle]

export const PadKeyKind = {
  // A B X Y: a circle, 48.
  Face: 'face',
  // L, R: a pill 84 × 36.
  Shoulder: 'shoulder',
  // Select, Start: a pill 60 × 32.
  System: 'system',
  // The quick menu: a circle 36 holding the `menu` glyph.
  Menu: 'menu',
} as const
export type PadKeyKind = (typeof PadKeyKind)[keyof typeof PadKeyKind]

// The pad: the letters', arrows' and glyph's colour, inherited by every part; nothing selectable.
export const PAD = 'font-sans text-pad-ink select-none'

// A key: its edge and fill by style; at rest 0.6, held (`:active`, or `held` from the screen) the
// held fill and 0.9: it comes forward, readable under the thumb. No animation: the answer is
// immediate. Shoulders, Select, Start and the menu take the touch on 48 (`touch-target`).
export const padKeyVariants = cva(
  'relative m-0 grid cursor-pointer touch-none place-items-center rounded-full border-pad-line border-solid p-0 text-inherit opacity-pad active:opacity-pad-held data-held:opacity-pad-held in-data-[pad=outline]:border-pad-outline-edge in-data-[pad=outline]:bg-transparent in-data-[pad=outline]:active:bg-pad-outline-held in-data-[pad=outline]:data-held:bg-pad-outline-held in-data-[pad=smoke]:border-pad-smoke-edge in-data-[pad=smoke]:bg-pad-smoke in-data-[pad=smoke]:active:bg-pad-smoke-held in-data-[pad=smoke]:data-held:bg-pad-smoke-held',
  {
    variants: {
      kind: {
        [PadKeyKind.Face]: 'size-pad-face text-pad-face',
        [PadKeyKind.Shoulder]: 'touch-target h-pad-shoulder-h w-pad-shoulder-w text-pad-shoulder',
        [PadKeyKind.System]: 'touch-target h-pad-system-h w-pad-system-w text-pad-system',
        [PadKeyKind.Menu]: 'touch-target size-pad-menu',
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
export const PAD_MENU_ICON = 'icon size-pad-menu-icon'

// The face keys (`.ed-pad__faces`): Nintendo's rhombus, X on top, Y left, A right, B below; with
// two keys A up right and B down left. Each key is placed by its `data-key`.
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
export const padDpadVariants = cva('relative size-pad-dpad touch-none', {
  variants: {
    held: { true: 'opacity-pad-held', false: 'opacity-pad' },
  },
  defaultVariants: { held: false },
})
export const PAD_DPAD_SVG = 'absolute inset-0 size-full overflow-visible'
export const PAD_CROSS_FILL =
  'stroke-none in-data-[pad=outline]:fill-transparent in-data-[pad=smoke]:fill-pad-smoke'
export const padArmVariants = cva('', {
  variants: {
    held: {
      true: 'in-data-[pad=outline]:fill-pad-outline-held in-data-[pad=smoke]:fill-pad-smoke-held',
      false: 'fill-transparent',
    },
  },
  defaultVariants: { held: false },
})
export const PAD_CROSS_EDGE =
  'fill-none in-data-[pad=outline]:stroke-pad-outline-edge in-data-[pad=smoke]:stroke-pad-smoke-edge'
export const PAD_ARROW = 'fill-current'

// The Circle Pad (`.ed-pad__stick`): a ring 104 with its knob 56, which follows the finger and
// fills while held.
export const padStickVariants = cva(
  'grid size-pad-stick touch-none place-items-center rounded-full border-pad-line border-solid in-data-[pad=outline]:border-pad-outline-edge in-data-[pad=outline]:bg-transparent in-data-[pad=smoke]:border-pad-smoke-edge in-data-[pad=smoke]:bg-pad-smoke',
  {
    variants: {
      held: { true: 'opacity-pad-held', false: 'opacity-pad' },
    },
    defaultVariants: { held: false },
  },
)
export const padKnobVariants = cva(
  'size-pad-knob rounded-full border-pad-line border-solid in-data-[pad=outline]:border-pad-outline-edge in-data-[pad=smoke]:border-pad-smoke-edge',
  {
    variants: {
      held: {
        true: 'in-data-[pad=outline]:bg-pad-outline-held in-data-[pad=smoke]:bg-pad-smoke-held',
        false: 'in-data-[pad=outline]:bg-transparent in-data-[pad=smoke]:bg-pad-smoke',
      },
    },
    defaultVariants: { held: false },
  },
)
