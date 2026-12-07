// A panel's content that always shows whole, with no scrollbar (G12, #382): drawn at a zoom that
// makes it fit its room, whole when it fits. With `columns`, a grid laid out in one or two
// columns, whichever lets it be drawn larger (keyTableGeometry.ts `fitColumns`). `room` is the
// part of the panel the content has (its size is the panel's), `content` the content inside it;
// both are watched, so a resize of the panel or a change of what it lists finds the zoom again,
// and they are followed when they come and go (a collapsed table has none). The zoom is set on the
// content's own style, measured at once (keyTableGeometry.ts `fitZoom` decides it), and kept in
// `zoom`.
import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { fitColumns, fitZoom } from './keyTableGeometry'

export function useFitZoom(
  room: Ref<HTMLElement | null>,
  content: Ref<HTMLElement | null>,
  options: { columns?: boolean } = {},
) {
  const zoom = ref(1)
  let observer: ResizeObserver | null = null

  function fit() {
    const box = room.value
    const inner = content.value
    if (!box || !inner) return
    // The room's width in the page's CSS px (the columns' threshold is in them); its height as
    // drawn, like the content's it is compared with.
    const width = box.clientWidth
    const height = box.getBoundingClientRect().height
    if (height <= 0) return
    const zoomed = () =>
      fitZoom(z => {
        inner.style.zoom = String(z)
        return inner.getBoundingClientRect().height / height
      })
    const lay = (columns: 1 | 2) => {
      inner.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`
    }
    let found: number
    if (options.columns) {
      const best = fitColumns(width, columns => {
        lay(columns)
        return zoomed()
      })
      lay(best.columns)
      found = best.zoom
    } else {
      found = zoomed()
    }
    inner.style.zoom = String(found)
    zoom.value = found
  }

  watch(
    [room, content],
    ([box, inner]) => {
      observer?.disconnect()
      observer = null
      // A test environment with no ResizeObserver draws the content whole.
      if (!box || !inner || typeof ResizeObserver === 'undefined') return
      observer = new ResizeObserver(() => fit())
      observer.observe(box)
      observer.observe(inner)
      fit()
    },
    { immediate: true, flush: 'post' },
  )
  onBeforeUnmount(() => observer?.disconnect())

  return { zoom, fit }
}
