// The focus kept when the Library swaps what it shows (review of R2-07, M3): the games search in an
// empty library puts the scene in place of «Scegli una cartella…», which had the focus, and the
// scene has nothing to focus; the search ending puts the games (or the empty state) back. Each
// time the focus left with the part that held it, the page's first control takes it; with none,
// the shell's current place does (`aria-current="page"`), and the page takes it back from there at
// the next swap. A focus the user moved elsewhere is left where it is.
import { nextTick, watch, type Ref, type WatchSource } from 'vue'
import { focusInitial } from '@/nav'

export function useFocusKept(root: Ref<HTMLElement | null>, swaps: WatchSource[]) {
  // Where the focus was parked while the page had nothing to focus.
  let parked: HTMLElement | null = null
  watch(swaps, async () => {
    await nextTick()
    const page = root.value
    if (!page) return
    const active = document.activeElement
    const lost = !active || active === document.body
    if (!lost && active !== parked) return
    parked = null
    focusInitial(page)
    if (page.contains(document.activeElement)) return
    parked = document.querySelector<HTMLElement>('[aria-current="page"]')
    parked?.focus()
  })
}
