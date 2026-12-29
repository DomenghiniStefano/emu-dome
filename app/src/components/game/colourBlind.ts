// `a11y.cblind` («Filtro per il daltonismo sul gioco») on the webview's canvas: the correction
// matrix Rust draws the native video with (`emudome_core::colour_blind`, generated into
// `colour-blind.json`), as an SVG feColorMatrix. Pure.
import matrices from '@/generated/colour-blind.json'

export type ColourBlindMode = keyof typeof matrices

export function isColourBlindMode(v: unknown): v is ColourBlindMode {
  return Object.keys(matrices).some(mode => mode === v)
}

/** The `values` of an `<feColorMatrix type="matrix">` (4×5, alpha unchanged). */
export function feColorMatrix(mode: ColourBlindMode): string {
  // Per row: red, green, blue, then no alpha and no offset.
  const rows = matrices[mode].map(row => [...row, 0, 0].join(' '))
  return [...rows, '0 0 0 1 0'].join(' ')
}
