// The touch controls' two styles (C08, `touch.tskin`, owner 2026-11-22), drawn by the design
// system's TouchControls (Kit «TouchControls»): «Fumé» (`smoke`, the default) and «Contorno»
// (`outline`). Settings files of an older layout are moved to these ids by the settings engine
// (store.rs, layout 2). Imported skins (our pack format, `.deltaskin`, RetroArch overlays) are
// Phase 5 (docs/decisions.md).
import { PadStyle } from '@/design-system/components/touch-controls'

export const TOUCH_SKINS = ['smoke', 'outline'] as const
export type TouchSkin = (typeof TOUCH_SKINS)[number]

/** A `touch.tskin` value: anything unknown is «Fumé». */
export const touchSkin = (value: unknown): TouchSkin =>
  TOUCH_SKINS.find(s => s === value) ?? 'smoke'

/** The pad's style for each setting value. */
export const PAD_STYLE: Record<TouchSkin, PadStyle> = {
  smoke: PadStyle.Smoke,
  outline: PadStyle.Outline,
}
