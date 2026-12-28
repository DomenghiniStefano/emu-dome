<script setup lang="ts">
// The app's sections (Kit «Navigation»): one component, three looks decided by the density, the
// side bar on the desktop, the tab bar at the bottom of the phone (a column on the left with the
// phone on its side, `edge`), the tabs at the top in TV with the shoulder keys at their sides. A
// `nav` named by `label`; each item a <button> (the app moves by state, not by URL, as Link) with
// `aria-current="page"` on the current section. Picking one emits `pick`; moving onto one does not.
//
// Keyboard: the bar is one Tab stop (a roving tabindex: the item last focused, else the current
// one); the arrows move between the items through nav.ts, as the controller's d-pad does (a held
// direction one item per press, `data-nav-once`, whose candidates include the items Tab skips),
// and Enter / A picks the focused one. Reka's RovingFocusGroup is not used: it would take the
// arrows itself along a fixed orientation, and the bar's runs down on the desktop and across on
// the phone and in TV, which only the density's CSS knows.
//
// L / R change section from any screen of the app. The scope whose root holds both the bar and the
// content (the shell's) passes them on with `tab: dir => navigation.step(dir)` (nav.ts
// `useNavScope`; the screens inside it are sections, `useNavSection`), so a Dialog, Menu or Popover
// open above, each a scope of its own, keeps them. They never wrap around; after one, the shell
// puts the focus on the first element of the new section.
import { computed, ref } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import { iconBadgeText } from '@/design-system/components/badge/badge'
import { Kbd, KbdShape } from '@/design-system/components/kbd'
import { sectionStep, tabStop } from './navigation'
import {
  NAVIGATION_BADGE,
  NAVIGATION_BADGE_DOT,
  NAVIGATION_ICON,
  NAVIGATION_ITEM,
  NAVIGATION_KEY,
  NAVIGATION_LABEL,
  NAVIGATION_PILL,
  NAVIGATION_RAIL_ITEM,
  NavigationEdge,
  navigationVariants,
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

const texts = useDsTexts()
const ids = computed(() => props.items.map(i => i.id))
// Two sections (the desktop's column, TV's tabs): `ed-nav--two`.
const barClass = computed(() =>
  cn(navigationVariants({ edge: props.edge, two: props.items.length === 2 })),
)
const itemClass = computed(() =>
  cn(NAVIGATION_ITEM, props.edge !== NavigationEdge.Bottom && NAVIGATION_RAIL_ITEM),
)
/** An item's name with the number waiting behind it («Notifiche: 2 da leggere»). */
function itemName(item: NavigationItem): string | undefined {
  if (typeof item.badge !== 'number') return undefined
  return texts.value.navBadgeName.replace('{name}', item.label).replace('{n}', String(item.badge))
}
const focused = ref<string | null>(null)
const stop = computed(() => tabStop(ids.value, focused.value, props.current))

/** L (-1) / R (1): the next section is picked; at either end nothing happens. Always handled. */
function step(dir: -1 | 1): boolean {
  const to = sectionStep(ids.value, props.current, dir)
  if (to !== null) emit('pick', to)
  return true
}
defineExpose({ step })
</script>

<template>
  <nav data-slot="ed-nav" :aria-label="label" data-nav-once :class="barClass">
    <Kbd v-if="keys" :shape="KbdShape.Shoulder" :class="NAVIGATION_KEY" aria-hidden="true">{{
      keys.prev
    }}</Kbd>
    <button
      v-for="item in items"
      :key="item.id"
      type="button"
      data-slot="ed-nav__item"
      data-ring="inset-touch"
      :tabindex="item.id === stop ? 0 : -1"
      :aria-current="item.id === current ? 'page' : undefined"
      :aria-label="itemName(item)"
      :class="itemClass"
      @focus="focused = item.id"
      @click="emit('pick', item.id)"
    >
      <span data-slot="ed-nav__pill" :class="NAVIGATION_PILL">
        <component :is="item.icon" :class="NAVIGATION_ICON" aria-hidden="true" />
        <span
          v-if="item.badge !== undefined"
          data-slot="ed-nav__badge"
          :class="item.badge === true ? NAVIGATION_BADGE_DOT : NAVIGATION_BADGE"
          aria-hidden="true"
          >{{ item.badge === true ? '' : iconBadgeText(item.badge) }}</span
        >
      </span>
      <span data-slot="ed-nav__label" :class="NAVIGATION_LABEL">{{ item.label }}</span>
    </button>
    <Kbd v-if="keys" :shape="KbdShape.Shoulder" :class="NAVIGATION_KEY" aria-hidden="true">{{
      keys.next
    }}</Kbd>
  </nav>
</template>
