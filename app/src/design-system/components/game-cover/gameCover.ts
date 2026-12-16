// The game's colour brought to a fixed lightness (Kit FOUNDATIONS «Il colore del gioco»): never
// used raw, it keeps only its hue, at a lightness and within a chroma the Kit fixes, so the
// contrast holds whatever the cover. bundle.css writes it as `oklch(from <colour> L clamp(min, c ·
// k, max) h)`; here the same rule in TypeScript, so it holds on a WebView without the relative
// colour syntax too, and the components set its result as a plain `oklch()`.

/** One use of the game's colour: its lightness and its chroma's bounds (`scale` × the colour's). */
export interface FixedLight {
  l: number
  min: number
  max: number
  scale?: number
}

/** A generated cover's field (`.ed-cover`, R7). */
export const COVER_FIELD: FixedLight = { l: 0.5, min: 0.06, max: 0.1 }
/** Its mark, tone on tone (`.ed-cover__mono`, R7). */
export const COVER_MARK: FixedLight = { l: 0.74, min: 0.06, max: 0.12 }
/** The game's light: a continue card in the dark, the phone's details head (R8, DS v2.1). */
export const GAME_CARD: FixedLight = { l: 0.31, min: 0.03, max: 0.055, scale: 0.5 }
/** The well of the game's picture (`.ed-continue__shot`): a fixed chroma. */
export const GAME_WELL: FixedLight = { l: 0.22, min: 0.03, max: 0.03 }

/** `#rgb` / `#rrggbb` → OKLCH (Björn Ottosson's matrices, as CSS Color 4); null if not a colour. */
export function toOklch(hex: string): { l: number; c: number; h: number } | null {
  const hexDigits = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())?.[1]
  if (hexDigits === undefined) return null
  const digits = hexDigits.length === 3 ? [...hexDigits].map(d => d + d).join('') : hexDigits
  const linear = (i: number) => {
    const v = parseInt(digits.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const [r, g, b] = [linear(0), linear(2), linear(4)]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const mm = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * mm - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s
  const c = Math.hypot(A, B)
  // A grey has no hue: CSS treats it as missing, which the relative syntax reads as 0.
  const h = c < 1e-4 ? 0 : ((((Math.atan2(B, A) * 180) / Math.PI) % 360) + 360) % 360
  return { l: L, c, h }
}

const round = (n: number, digits: number) => Number(n.toFixed(digits))

/** The colour at the rule's lightness and chroma, as CSS; undefined if `hex` is not a colour (the
 * component then keeps its ground). */
export function fixedLight(hex: string, rule: FixedLight): string | undefined {
  const o = toOklch(hex)
  if (!o) return undefined
  const c = Math.min(rule.max, Math.max(rule.min, o.c * (rule.scale ?? 1)))
  return `oklch(${rule.l} ${round(c, 4)} ${round(o.h, 2)})`
}

/** The Kit's fallback where the colour is not one yet (an empty colour before it is read from the
 * picture, an `rgb()` value): the first cover colour (`.ed-cover{--cover-bg:var(--cover-1)}`,
 * `.ed-continue{--game:var(--cover-1)}`), so a cover or a card is never left transparent. */
export const GAME_FALLBACK = 'var(--cover-1)'

/** `fixedLight`, or `fallback` when `hex` is not a colour. */
export const gameColour = (hex: string, rule: FixedLight, fallback = GAME_FALLBACK): string =>
  fixedLight(hex, rule) ?? fallback

/** A generated cover's mark: two initials (the first two words', or a lone word's first two
 * letters) and one letter, upper case. */
export function monogram(title: string): { one: string; two: string } {
  const initials = title
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(word => [...word])
  const [first = [], second] = initials
  const two = second ? [first[0], second[0]].join('') : first.slice(0, 2).join('')
  return { one: (first[0] ?? '').toLocaleUpperCase(), two: two.toLocaleUpperCase() }
}
