<script setup lang="ts">
// The column of a section's categories (Kit «SideNav»): Settings, Controller e tastiera, Spazio, an
// editor, on the desktop and in TV (the phone shows the categories as a page of rows instead). It
// says where you are inside the section and drives the panel beside it: picking a category emits
// `pick`; moving onto one does not. A `nav` named by `label`; each item a <button> (as Link) with
// `aria-current="true"` on the current one, which the list scrolls into view by itself.
//
// Controller and keyboard: nav.ts moves among the items spatially (in TV ← reaches the column from
// the panel) and clicks the focused one on A / Enter.
//
// The default slot is the header above the groups (the section's title, its search on the
// desktop), 12 above them.
import { nextTick, ref, watch } from 'vue'
import { useDsTexts } from '@/design-system/lib/texts'
import {
  SIDENAV,
  SIDENAV_FADE,
  SIDENAV_MODCOUNT,
  SR_ONLY,
  SIDENAV_GROUP,
  SIDENAV_GROUP_LABEL,
  SIDENAV_GROUPS,
  SIDENAV_ITEM,
  SIDENAV_ITEMS,
  SIDENAV_SUB,
  SIDENAV_TEXT,
  SIDENAV_TITLE,
  type SideNavGroup,
} from './variants'
import { nearestScrollTop } from './sideNav'

const props = defineProps<{
  groups: SideNavGroup[]
  current: string | null
  /** The column's accessible name («Categorie delle impostazioni»). */
  label: string
}>()
const emit = defineEmits<{ pick: [id: string] }>()

const texts = useDsTexts()
const list = ref<HTMLElement | null>(null)
// The current item stays in view, whole: only the column's own list scrolls (`scrollIntoView` would
// scroll every ancestor too, the page's `main` included).
watch(
  () => props.current,
  async () => {
    await nextTick()
    const box = list.value
    const item = box?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!box || !item) return
    const top = item.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
    // Clear of the fade at either edge (the list's `scroll-padding-block`).
    box.scrollTop = nearestScrollTop(
      Math.max(0, top - SIDENAV_FADE),
      item.offsetHeight + SIDENAV_FADE * 2,
      box.scrollTop,
      box.clientHeight,
    )
  },
  { immediate: true },
)
</script>

<template>
  <nav data-slot="ed-sidenav" :aria-label="label" :class="SIDENAV">
    <!-- The header: the section's title and, on the desktop, its search. -->
    <slot />
    <div ref="list" data-slot="ed-sidenav__scroll" :class="SIDENAV_GROUPS">
      <!-- A group with no title is its items alone, among the groups (`contents`). -->
      <component
        :is="group.label ? 'section' : 'div'"
        v-for="group in groups"
        :key="group.id"
        :data-slot="group.label ? 'ed-sidenav__group' : undefined"
        :class="group.label ? SIDENAV_GROUP : 'contents'"
      >
        <h2 v-if="group.label" data-slot="ed-group-label" :class="SIDENAV_GROUP_LABEL">
          {{ group.label }}
        </h2>
        <div data-slot="ed-sidenav__items" :class="SIDENAV_ITEMS">
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            data-slot="ed-sidenav__item"
            data-ring="inset"
            :aria-current="item.id === current ? 'true' : undefined"
            :class="SIDENAV_ITEM"
            @click="emit('pick', item.id)"
          >
            <span :class="SIDENAV_TEXT">
              <span :class="SIDENAV_TITLE">{{ item.label }}</span>
              <span v-if="item.sub" :class="SIDENAV_SUB">{{ item.sub }}</span>
              <span v-if="item.count" :class="SIDENAV_SUB">
                <span data-slot="ed-modcount" :class="SIDENAV_MODCOUNT"
                  ><span :class="SR_ONLY">{{ texts.modcountName(item.count) }}</span
                  ><span aria-hidden="true">{{ texts.modcount(item.count) }}</span></span
                >
              </span>
            </span>
          </button>
        </div>
      </component>
    </div>
  </nav>
</template>
