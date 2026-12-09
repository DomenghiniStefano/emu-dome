// The right stick's cursor over the DS touch screen (`pad.pointer` = `right_stick`, #286): where
// Rust says the stylus is, as shares of the window, and what the interface draws there. Rust places
// it (`emudome_core::stick_pointer`, through the screens' own composition); this only draws.
import type { StickCursor } from '@/emu'

/** The ring's centre as CSS percentages of the full-window layer, held inside the window. */
export function cursorPlace(cursor: Pick<StickCursor, 'x' | 'y'>): { left: string; top: string } {
  const share = (v: number) => `${Math.min(100, Math.max(0, Number.isFinite(v) ? v * 100 : 50))}%`
  return { left: share(cursor.x), top: share(cursor.y) }
}
