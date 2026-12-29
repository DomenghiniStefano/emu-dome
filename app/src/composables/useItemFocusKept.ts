// The focus kept in a list whose items change by themselves (a Drive game downloaded leaves «Solo
// su Google Drive», or moves in the grid; «Carica» gives way to «…»). When what held the focus
// leaves the DOM, it goes to: its item, if that is still there (moved, or its control replaced),
// else the item that followed it, else the one before, else the same game wherever it went, else
// the page's first control (nav.ts). Items are the elements carrying `attr`, its value their id.
// A focus that was not in an item is left to whoever owns it (useFocusKept, the grid's window).
import { onScopeDispose, watch, type Ref } from 'vue'
import { focusInitial } from '@/nav'

export function useItemFocusKept(root: Ref<HTMLElement | null>, attr: string) {
  let held: HTMLElement | null = null
  let item: HTMLElement | null = null
  function hold(e: Event) {
    held = e.target as HTMLElement
    item = held.closest<HTMLElement>(`[${attr}]`)
  }

  /** The first item still there from `from` on, along its siblings. */
  function near(from: Node | null, along: 'nextSibling' | 'previousSibling') {
    for (let n = from; n; n = n[along])
      if (n instanceof HTMLElement && n.hasAttribute(attr) && n.isConnected) return n
    return null
  }

  const observer = new MutationObserver(records => {
    const was = item
    const page = root.value
    if (!page || !was || !held) return
    const gone = records.find(r => [...r.removedNodes].some(n => n.contains(held)))
    if (!gone || (document.activeElement && document.activeElement !== document.body)) return
    if (held.isConnected) return held.focus()
    const id = was.getAttribute(attr)
    const to = was.isConnected
      ? was
      : (near(gone.nextSibling, 'nextSibling') ??
        near(gone.previousSibling, 'previousSibling') ??
        [...page.querySelectorAll<HTMLElement>(`[${attr}]`)].find(
          el => el.getAttribute(attr) === id,
        ))
    focusInitial(to ?? page)
  })

  function stop() {
    observer.disconnect()
    root.value?.removeEventListener('focusin', hold)
  }
  watch(
    root,
    (el, old) => {
      observer.disconnect()
      old?.removeEventListener('focusin', hold)
      held = item = null
      if (!el) return
      el.addEventListener('focusin', hold)
      observer.observe(el, { childList: true, subtree: true })
    },
    { immediate: true, flush: 'post' },
  )
  onScopeDispose(stop)
}
