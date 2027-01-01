// What a setting's row says beside its name, shared by SettingRow and BindingRow (bundle.css
// `.ed-setting__head`, `__mark`, `__origin`): the name's line, the line under the
// name and the small Button in it («Ripristina», «Usa il valore di…»); and the arrival from a
// search (`is-found`), shared with ListItem.
import { onBeforeUnmount, ref, watch } from 'vue'

// The name's line: the name and a Badge, wrapping; the Badge centred on the line.
export const SETTING_HEAD = 'flex flex-wrap items-baseline gap-x-2 gap-y-1'
export const SETTING_BADGE = 'self-center'
// A mark after the name, text and dot in `danger`, never a ground nor an icon: the quick menu's «In
// prova» (QuickSetting). A setting row shows no «Modificato»: a change is saved at once, and the
// row's «Ripristina» is the only sign of it.
export const SETTING_MARK =
  'inline-flex items-center gap-1.5 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-medium text-danger before:size-(--d-dot) before:rounded-full before:bg-current'
// The line under the name: where the value comes from, the lock and why, or the way back. 400 in
// TV too (bundle.css 660; not in 1640's TV list).
export const SETTING_ORIGIN =
  'flex flex-wrap items-center gap-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
// Its Button as small as the line, its words lined up with the name, at the label's weight
// (bundle.css 662 changes only the size).
export const SETTING_RESET =
  '-ml-1 h-auto px-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-medium'

// Ridisegno 2 · 03 (`.ed-list > .is-found`): a row opened from a search result, an ink edge of 2
// inside, the field's radius, over its neighbours' separators.
export const FOUND =
  'z-raised rounded-(--d-r-field) inset-ring-(length:--border-width-strong) inset-ring-ink before:hidden [&+*]:before:hidden'

/** How long the ring of a row opened from a search stays (DS.md «Select · SettingRow»: «per 2 s»). */
export const FOUND_MS = 2000

/** `is-found`: true for FOUND_MS each time `lit()` turns true (at the mount too: the row arrives
 * because the user chose its result). */
export function useFound(lit: () => boolean | undefined) {
  const found = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    () => !!lit(),
    on => {
      clearTimeout(timer)
      found.value = on
      if (on) timer = setTimeout(() => (found.value = false), FOUND_MS)
    },
    { immediate: true },
  )
  onBeforeUnmount(() => clearTimeout(timer))
  return found
}
