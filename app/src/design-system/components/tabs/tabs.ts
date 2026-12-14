/** Where a row that scrolls is: not at its start (`scrolled`, fades its start too) and at its end
 * (`end`, no fade at its end). */
export function scrollEdges(
  left: number,
  width: number,
  total: number,
): { scrolled: boolean; end: boolean } {
  return { scrolled: left > 0, end: left + width >= total - 1 }
}
