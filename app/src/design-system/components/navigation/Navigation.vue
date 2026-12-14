<script setup lang="ts">
// The app's sections (Kit «Navigation»): one component, three looks decided by the density, the
// side bar on the desktop, the tab bar at the bottom of the phone (a column on the camera's edge
// with the phone on its side, `edge`), the tabs at the top in TV with the shoulder keys at their
// sides. A `nav` named by `label`; each item a <button> (the app moves by state, not by URL, as
// Link) with `aria-current="page"` on the current section. Picking one emits `pick`; moving onto
// one does not.
//
// Controller and keyboard: nav.ts moves among the items with the arrows and the d-pad (a held
// direction one item per press, `data-nav-once`) and clicks the focused one on A / Enter. L / R
// change section from any screen of the app: the screen's scope passes them on with
// `tab: dir => navigation.step(dir)` (nav.ts `useNavScope`), so a Dialog, Menu or Popover open
// above it, each a scope of its own, keeps them; they never wrap around.
import { computed } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { Kbd, KbdShape } from '@/design-system/components/kbd'
import {
  NAVIGATION_ICON,
  NAVIGATION_ITEM,
  NAVIGATION_LABEL,
  NAVIGATION_PILL,
  NAVIGATION_RAIL_ITEM,
  NavigationEdge,
  navigationVariants,
  sectionStep,
  type NavigationItem,
} from './variants'

const props = withDefaults(
  defineProps<{
    items: NavigationItem[]
    /** The section shown; null while a page over the sections is. */
    current: string | null
    /** The bar's accessible name («Sezioni»). */
    label: string
    /** The phone's placement (touch density only). */
    edge?: NavigationEdge
    /** TV: the connected controller's names of the shoulder keys at the tabs' sides (L / R, LB /
     * RB, L1 / R1); none, no keys. */
    keys?: { prev: string; next: string }
  }>(),
  { edge: NavigationEdge.Bottom },
)
const emit = defineEmits<{ pick: [id: string] }>()

const ids = computed(() => props.items.map(i => i.id))

/** L (-1) / R (1): the next section is picked; at either end nothing happens. Always handled. */
function step(dir: -1 | 1): boolean {
  const to = sectionStep(ids.value, props.current, dir)
  if (to !== null) emit('pick', to)
  return true
}
defineExpose({ step })

const key = 'mx-4 hidden tv:inline-flex'
</script>

<template>
  <nav data-slot="nav" :aria-label="label" data-nav-once :class="cn(navigationVariants({ edge }))">
    <Kbd v-if="keys" :shape="KbdShape.Shoulder" :class="key" aria-hidden="true">{{
      keys.prev
    }}</Kbd>
    <button
      v-for="item in items"
      :key="item.id"
      type="button"
      data-slot="nav__item"
      data-ring="inset-touch"
      :aria-current="item.id === current ? 'page' : undefined"
      :class="[NAVIGATION_ITEM, edge !== NavigationEdge.Bottom && NAVIGATION_RAIL_ITEM]"
      @click="emit('pick', item.id)"
    >
      <span data-slot="nav__pill" :class="NAVIGATION_PILL">
        <component :is="item.icon" :class="NAVIGATION_ICON" aria-hidden="true" />
      </span>
      <span data-slot="nav__label" :class="NAVIGATION_LABEL">{{ item.label }}</span>
    </button>
    <Kbd v-if="keys" :shape="KbdShape.Shoulder" :class="key" aria-hidden="true">{{
      keys.next
    }}</Kbd>
  </nav>
</template>
