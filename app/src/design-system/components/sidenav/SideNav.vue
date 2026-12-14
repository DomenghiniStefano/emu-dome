<script setup lang="ts">
// The column of a section's categories (Kit «SideNav»): Settings, Controller e tastiera, Spazio, an
// editor, on the desktop and in TV (the phone shows the categories as a page of rows instead). It
// says where you are inside the section and drives the panel beside it: picking a category emits
// `pick`; moving onto one does not. A `nav` named by `label`; each item a <button> (as Link) with
// `aria-current="true"` on the current one, which the list scrolls into view by itself.
//
// Controller and keyboard: nav.ts moves among the items spatially (in TV ← reaches the column from
// the panel) and clicks the focused one on A / Enter.
import { nextTick, ref, watch } from 'vue'
import { Badge } from '@/design-system/components/badge'
import {
  SIDENAV_GROUP,
  SIDENAV_GROUP_LABEL,
  SIDENAV_GROUPS,
  SIDENAV_ITEM,
  SIDENAV_ITEMS,
  SIDENAV_SUB,
  SIDENAV_TITLE,
  type SideNavGroup,
} from './variants'

const props = defineProps<{
  groups: SideNavGroup[]
  current: string | null
  /** The column's accessible name («Categorie delle impostazioni»). */
  label: string
}>()
const emit = defineEmits<{ pick: [id: string] }>()

const list = ref<HTMLElement | null>(null)
// The current item stays in view, whole.
watch(
  () => props.current,
  async () => {
    await nextTick()
    list.value
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView({ block: 'nearest' })
  },
  { immediate: true },
)
</script>

<template>
  <nav
    data-slot="sidenav"
    :aria-label="label"
    class="flex min-h-0 min-w-0 flex-col gap-3 overflow-hidden"
  >
    <div ref="list" data-slot="sidenav__groups" :class="SIDENAV_GROUPS">
      <!-- A group with no title is its items alone, among the groups (`contents`). -->
      <component
        :is="group.label ? 'section' : 'div'"
        v-for="group in groups"
        :key="group.id"
        :data-slot="group.label ? 'sidenav__group' : undefined"
        :class="group.label ? SIDENAV_GROUP : 'contents'"
      >
        <h2 v-if="group.label" data-slot="sidenav__label" :class="SIDENAV_GROUP_LABEL">
          {{ group.label }}
        </h2>
        <div data-slot="sidenav__items" :class="SIDENAV_ITEMS">
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            data-slot="sidenav__item"
            data-ring="inset"
            :aria-current="item.id === current ? 'true' : undefined"
            :class="SIDENAV_ITEM"
            @click="emit('pick', item.id)"
          >
            <span class="flex min-w-0 flex-1 flex-col">
              <span :class="SIDENAV_TITLE">{{ item.label }}</span>
              <span v-if="item.sub" :class="SIDENAV_SUB">{{ item.sub }}</span>
            </span>
            <Badge v-if="item.count !== undefined" :count="item.count" class="flex-none" />
          </button>
        </div>
      </component>
    </div>
  </nav>
</template>
