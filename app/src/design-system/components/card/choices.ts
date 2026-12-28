// Ridisegno 2 · 03: the phone's strip of choice cards opens with the chosen card in view (DS.md
// «Card»: «striscia che scorre sul telefono con la scelta in vista all'apertura»). Sideways only,
// and only when the strip scrolls: the page itself never moves.
export function revealChosen(strip: HTMLElement): void {
  if (strip.scrollWidth <= strip.clientWidth) return
  const chosen = strip.querySelector<HTMLElement>(':scope > [data-state="checked"]')
  if (!chosen) return
  const pad = parseFloat(getComputedStyle(strip).paddingLeft) || 0
  const left = chosen.getBoundingClientRect().left - strip.getBoundingClientRect().left
  const right = left + chosen.offsetWidth
  if (left >= pad && right <= strip.clientWidth - pad) return
  strip.scrollLeft += left - pad
}
