// The cross as the Kit draws it (TouchControls preview.html), in its 116 box: the outline with arm
// ends of radius 4, each arm's square (lit while held, clipped to the outline) and its arrow.
export const PAD_DPAD_BOX = 116
/** The edge's width in the box's units (`--pk-line`, 1.5: the box is drawn at 116 CSS px). */
export const PAD_LINE = 1.5

export const PAD_CROSS =
  'M43 1.5H73a4 4 0 0 1 4 4V39H110.5a4 4 0 0 1 4 4V73a4 4 0 0 1-4 4H77V110.5a4 4 0 0 1-4 4H43a4 4 0 0 1-4-4V77H5.5a4 4 0 0 1-4-4V43a4 4 0 0 1 4-4H39V5.5a4 4 0 0 1 4-4Z'

export type PadDirection = 'up' | 'down' | 'left' | 'right'

export const PAD_ARMS: { dir: PadDirection; arm: string; arrow: string }[] = [
  { dir: 'up', arm: 'M39 0H77V39H39z', arrow: 'M58 13l7 9h-14z' },
  { dir: 'down', arm: 'M39 77H77V116H39z', arrow: 'M58 103l7-9h-14z' },
  { dir: 'left', arm: 'M0 39H39V77H0z', arrow: 'M13 58l9-7v14z' },
  { dir: 'right', arm: 'M77 39H116V77H77z', arrow: 'M103 58l-9-7v14z' },
]
