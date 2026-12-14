// The interface's scale is CSS `zoom` on <html> (`a11y.textsize`, `general.uiscale`). Floating UI,
// which places Reka's popper content, measures the anchor with getBoundingClientRect (screen px, zoom
// included) and writes the position as CSS px inside the zoomed page, where it is zoomed once more.
// These hand it the anchor and the window in CSS px instead; at 100% they are the plain ones.
// A copy of the old design system's select/zoomedReference.ts, which this folder may not import; that
// one goes with it (Trello «Ridisegno 29»).

/** The page's zoom on <html> (1 when none). */
export function pageZoom(): number {
  return parseFloat(getComputedStyle(document.documentElement).zoom) || 1
}

/** A length token (`--spacing-2`) in CSS px, for the offsets Floating UI takes as numbers. */
export function tokenPx(name: string): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0
}

/** A Floating UI reference for `el` measured in the zoomed page's CSS px. */
export function zoomedReference(el: HTMLElement) {
  return {
    // Floating UI follows the scrolling ancestors of this element.
    contextElement: el,
    getBoundingClientRect(): DOMRect {
      const z = pageZoom()
      const r = el.getBoundingClientRect()
      return new DOMRect(r.x / z, r.y / z, r.width / z, r.height / z)
    },
  }
}

/**
 * The window as a Floating UI collision boundary in CSS px. Reka types its boundary as elements;
 * Floating UI also takes a rectangle, whose getters are read at each placement.
 */
export function zoomedBoundary(): Element {
  const viewport = {
    x: 0,
    y: 0,
    get width() {
      return window.innerWidth / pageZoom()
    },
    get height() {
      return window.innerHeight / pageZoom()
    },
  }
  return viewport as unknown as Element
}
