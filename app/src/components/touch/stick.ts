// The touch Circle Pad's value (Trello #29), pure: a finger at (x, y), each -1..1 across the
// ring (y downwards), held to the unit circle, with a small dead zone in the middle so a resting
// thumb does not drift.

/** How far the drawn knob's centre travels at a full lean, CSS px: the Circle Pad's ring radius
 * less its knob's (Kit «TouchControls»: `--pk-stick` 104, `--pk-knob` 56, bundle.css 776;
 * tokens/density.css `[data-slot='ed-pad']`). A copy: change it with those two. */
export const KNOB_TRAVEL = (104 - 56) / 2

/** The drawn knob's offset for a stick value or a lean, each -1..1. */
export const knobAt = (v: readonly [number, number]) => ({
  x: v[0] * KNOB_TRAVEL,
  y: v[1] * KNOB_TRAVEL,
})

/** Under this distance from the centre the stick stays centred. */
export const STICK_DEADZONE = 0.12

/** The stick's value for a finger at (`x`, `y`): inside the circle, 0 in the dead zone, values
 * rounded to 3 decimals. */
export function stickAt(x: number, y: number): [number, number] {
  const r = Math.hypot(x, y)
  if (!Number.isFinite(r) || r <= STICK_DEADZONE) return [0, 0]
  const k = r > 1 ? 1 / r : 1
  const round = (v: number) => Math.round(v * 1000) / 1000 || 0
  return [round(x * k), round(y * k)]
}
