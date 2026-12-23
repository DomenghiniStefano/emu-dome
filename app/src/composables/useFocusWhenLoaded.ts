// A section's first control takes the focus once its content is there (Saves, Cloud). The shell
// autofocuses on mount, before the content is known, so the focus first sits on the rail's current
// item; once `loaded` is true (already on mount, or later), the first `data-nav-initial` control of
// `root` takes it, once, unless the user has already moved it somewhere else.
import { nextTick, watch, type Ref } from 'vue'
import { focusInitial } from '@/nav'

export function useFocusWhenLoaded(root: Ref<HTMLElement | null>, loaded: Ref<boolean>) {
  let focused = false
  watch(
    loaded,
    async () => {
      if (focused || !loaded.value) return
      await nextTick()
      // Read again once drawn: a content known at setup can go back to loading on mount (Cloud
      // doubts a signed-out status until the credential store answers); the next load focuses.
      if (focused || !loaded.value || !root.value) return
      focused = true
      focusInitial(root.value, { unlessMoved: true })
    },
    { immediate: true },
  )
}
