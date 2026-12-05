// The DS / 3DS touch screen from the mouse or a finger: what the interface reports. Only where the
// pointer is and in which area; Rust composes the screens and maps the point to the touch screen
// (`emudome_core::screens::pointer_at`), so the mapping lives in one tested place.
import type { PointerArea, ScreenStatus, VideoMode } from '@/emu'
import { insetShares, type InsetPx } from './inset'

/** What the pointer's position is measured against: the window, and the menu's inset. */
export interface Viewport {
  innerWidth: number
  innerHeight: number
  devicePixelRatio: number
}

/**
 * The area the screens are composed in, in the renderer's unit (`scale` per CSS pixel): the
 * window, `inset` (CSS pixels) kept clear for the quick menu or the touch controls. The webview
 * canvas asks Rust for its placements in it (scale 1); the touch screen is measured against it.
 */
export function viewArea(view: Viewport, scale: number, inset: InsetPx): PointerArea {
  return {
    width: view.innerWidth * scale,
    height: view.innerHeight * scale,
    inset: insetShares(inset, view.innerWidth, view.innerHeight),
  }
}

/**
 * The point and area in the renderer's unit: the native video draws in physical pixels, the
 * webview canvas in CSS pixels (each composes the screens in its own unit, in Rust).
 * `inset`: the CSS pixels kept clear for the quick menu or the touch controls.
 */
export function pointerArgs(
  clientX: number,
  clientY: number,
  view: Viewport,
  mode: VideoMode,
  inset: InsetPx,
): { x: number; y: number; area: PointerArea } {
  const scale = mode === 'native' ? view.devicePixelRatio || 1 : 1
  return { x: clientX * scale, y: clientY * scale, area: viewArea(view, scale, inset) }
}

/** What decides whether the pointer on the game is the stylus. */
export interface StylusInputs {
  /** A game is open. */
  game: boolean
  /** The open game's screens as Rust sent them (`emu://screens`); null before the first answer. */
  screens: Pick<ScreenStatus, 'dualScreen'> | null
  /** The quick menu (or another overlay) has the input. */
  menuOpen: boolean
  /** The game's bottom screen is the touchpad (`touch.tbpad`): never the stylus. */
  padOff: boolean
}

/**
 * The mouse or a finger on the game is the stylus while a game with a touch screen runs (what
 * Rust says: `ScreenStatus.dualScreen`, the core profile's two screens, NDS and 3DS alike, never a
 * console list here), no menu has the input, and the bottom screen is not the touchpad.
 */
export const stylusActive = (s: StylusInputs): boolean =>
  s.game && s.screens?.dualScreen === true && !s.menuOpen && !s.padOff

/** A press on an interface element (on-screen buttons, the d-pad, the menu) is not a touch. */
export function isInterfaceTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('button, a, input, select, textarea, [role], [tabindex]') !== null
  )
}
