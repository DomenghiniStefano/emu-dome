// Ridisegno 2 · 05: the inner page the AppShell holds (package DS.md §4 «AppShell»: an inner page
// has one bar, `ed-shell__bar ed-appbar`, the way back, its title, no Navigation). A page deep in
// the screen (a SectionPage with `back`) tells the shell around it; the shell draws that bar on the
// phone, where the page then hides its own. The last page to tell wins (a page inside a page).
import {
  computed,
  inject,
  onBeforeUnmount,
  provide,
  shallowRef,
  type ComputedRef,
  type InjectionKey,
} from 'vue'

export interface InnerPage {
  title: string
  back: () => void
  /** The page draws its own top row (the phone's Settings search, a11-221): the shell keeps its
   * bar empty and draws no Navigation. */
  own?: boolean
}
type Entry = () => InnerPage | null
interface InnerPages {
  add: (e: Entry) => void
  remove: (e: Entry) => void
}
const KEY: InjectionKey<InnerPages> = Symbol('innerPages')

/** The shell's side: the inner page shown now, or null at a section's root. */
export function provideInnerPages(): ComputedRef<InnerPage | null> {
  const entries = shallowRef<Entry[]>([])
  provide(KEY, {
    add: e => (entries.value = [...entries.value, e]),
    remove: e => (entries.value = entries.value.filter(x => x !== e)),
  })
  return computed(() => {
    for (let i = entries.value.length - 1; i >= 0; i--) {
      const page = entries.value[i]?.()
      if (page) return page
    }
    return null
  })
}

/** The page's side: `get` says the page while it is an inner one (null otherwise). True when a
 * shell is around to draw it. */
export function useInnerPage(get: Entry): boolean {
  const pages = inject(KEY, null)
  if (!pages) return false
  pages.add(get)
  onBeforeUnmount(() => pages.remove(get))
  return true
}
