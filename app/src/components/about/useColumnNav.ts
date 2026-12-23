// ↑ ↓ on a page that is one column of texts and rows (the licences, «Novità»): the previous or the
// next of them in their order, whatever stands nearer in the categories beside it; a licence of
// hundreds of steps is not measured whole either. At the ends, ◀ and ▶ move spatially as everywhere.
import type { Ref } from 'vue'
import { useNavGrid } from '@/nav'

export function useColumnNav(root: Ref<HTMLElement | null>) {
  useNavGrid(root, (from, dir) => {
    if (dir !== 'up' && dir !== 'down') return false
    // The way back is not laid out in TV.
    const all = [
      ...(root.value?.querySelectorAll<HTMLElement>('a, button, [tabindex="0"]') ?? []),
    ].filter(el => el === from || el.getClientRects().length > 0)
    return all[all.indexOf(from) + (dir === 'down' ? 1 : -1)] ?? false
  })
}
