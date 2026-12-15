/**
 * The scrollTop that shows an item whole with the least movement: `itemTop` is the item's offset in
 * the scrolled content, `viewTop` the current scrollTop. Unchanged when it is already fully visible.
 */
export function nearestScrollTop(
  itemTop: number,
  itemHeight: number,
  viewTop: number,
  viewHeight: number,
): number {
  if (itemTop < viewTop) return itemTop
  if (itemTop + itemHeight > viewTop + viewHeight) return itemTop + itemHeight - viewHeight
  return viewTop
}
