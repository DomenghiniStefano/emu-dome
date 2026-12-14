// The Kit page's readings of the tokens, pure: which variables a token file declares, and a colour
// as the browser computes it written as the hex FOUNDATIONS uses.

/** The names (without `--`) of the variables `css` declares that start with `prefix-`, once each. */
export const declared = (css: string, prefix: string): string[] => [
  ...new Set(
    [...css.matchAll(new RegExp(`(?<![\\w-])--(${prefix}-[a-z0-9-]+)\\s*:`, 'g'))].map(
      ([, n]) => n ?? '',
    ),
  ),
]

const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, '0')

/** `rgb(r, g, b)` / `rgba(r, g, b, a)` (a computed colour) as `#rrggbb` / `#rrggbbaa`; anything else as it is. */
export function toHex(colour: string): string {
  const m = colour.match(
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/,
  )
  if (!m) return colour
  const [, r, g, b, a] = m
  const alpha = a === undefined || Number(a) === 1 ? '' : hex2(Number(a) * 255)
  return `#${hex2(Number(r))}${hex2(Number(g))}${hex2(Number(b))}${alpha}`
}
