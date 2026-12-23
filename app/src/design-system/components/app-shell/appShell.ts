// Which of the three layouts the AppShell stands in, read from the density around it (FOUNDATIONS
// «Densità»: `data-density="touch"`, `data-layout="tv"`, on <html> in the app, on a frame in the
// Kit). The shell's parts change order with it (the focus follows the order on screen), which CSS
// alone cannot do.
import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

export const ShellLayout = { Desk: 'desk', Touch: 'touch', Tv: 'tv' } as const
export type ShellLayout = (typeof ShellLayout)[keyof typeof ShellLayout]

/** The layout `el` stands in. */
export function layoutOf(el: Element | null): ShellLayout {
  if (el?.closest('[data-layout="tv"]')) return ShellLayout.Tv
  if (el?.closest('[data-density="touch"]')) return ShellLayout.Touch
  return ShellLayout.Desk
}

/** The layout around `root`, followed while mounted (TV mode comes and goes at run time). */
export function useShellLayout(root: Ref<HTMLElement | null>): Ref<ShellLayout> {
  const layout = ref<ShellLayout>(ShellLayout.Desk)
  const read = () => (layout.value = layoutOf(root.value))
  let observer: MutationObserver | undefined
  onMounted(() => {
    read()
    observer = new MutationObserver(read)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-density', 'data-layout'],
    })
  })
  onBeforeUnmount(() => observer?.disconnect())
  return layout
}
