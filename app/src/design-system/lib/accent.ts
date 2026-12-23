// `general.accent` (T02 «Colore d’accento») as the Kit's accent: `data-accent` on <html>, whose values
// tokens/colors.css holds (FOUNDATIONS «Accenti»). The swatches are the Rust catalogue's
// (`app/src/generated/settings-catalog.json`), in the Kit's order: amber, violet, blue, teal, pink.
import catalog from '@/generated/settings-catalog.json'

/** The Kit's five accents, in the order of `general.accent`'s swatches. */
export const ACCENT_IDS = ['dome', 'iris', 'cobalt', 'lagoon', 'berry'] as const
export type AccentId = (typeof ACCENT_IDS)[number]

const SWATCHES: readonly string[] = catalog.colours['general.accent'].swatches

/** The accent of a `general.accent` value; amber (`dome`, the default) for anything else. */
export function accentId(swatch: unknown): AccentId {
  const i = typeof swatch === 'string' ? SWATCHES.indexOf(swatch.trim().toLowerCase()) : -1
  return ACCENT_IDS[i] ?? 'dome'
}
