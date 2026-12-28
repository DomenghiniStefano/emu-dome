/** Where a row that scrolls sideways stands: at its start, at its end (1 px of slack for a
 * fractional scroll position under the interface zoom). */
export function carouselEnds(scrollLeft: number, clientWidth: number, scrollWidth: number) {
  return { start: scrollLeft <= 1, end: scrollLeft + clientWidth >= scrollWidth - 1 }
}

/** One step of the arrows: a card and the gap after it (the row snaps on each card), in the
 * row's own CSS px as `scrollBy` takes them (`offsetWidth`, not the rect, which the interface
 * zoom scales). */
export function carouselStep(row: HTMLElement): number {
  const card = row.firstElementChild as HTMLElement | null
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0
  return (card?.offsetWidth ?? row.clientWidth) + gap
}
