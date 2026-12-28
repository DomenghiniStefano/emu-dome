<script setup lang="ts">
// Ridisegno 2 · 03: «Come funziona» at the foot of a page (`ed-howto`, DS.md: the Cloud page):
// rows of text with their icon, which do nothing; two columns on the computer and in TV. In TV
// each row is a stop of the focus (the text is read at the TV's distance one row at a time), so
// there it takes `tabindex`.
import type { Component } from 'vue'
import { computed, onMounted, ref } from 'vue'
import { ShellLayout, useShellLayout } from '@/design-system/components/app-shell/appShell'
import List from './List.vue'
import ListItem from './ListItem.vue'
import { HOWTO, HOWTO_ITEM, HOWTO_TEXT } from './variants'

defineProps<{ items: readonly { icon: Component; text: string }[] }>()

// The layout around the list, followed while it is shown (TV mode comes and goes at run time).
const root = ref<InstanceType<typeof List> | null>(null)
const el = ref<HTMLElement | null>(null)
onMounted(() => {
  const own: unknown = root.value?.$el
  el.value = own instanceof HTMLElement ? own : null
})
const layout = useShellLayout(el)
const tv = computed(() => layout.value === ShellLayout.Tv)
</script>

<template>
  <List ref="root" data-howto :class="HOWTO">
    <ListItem
      v-for="item in items"
      :key="item.text"
      as="div"
      :icon="item.icon"
      :tabindex="tv ? 0 : undefined"
      :data-ring="tv ? 'inset' : undefined"
      :class="HOWTO_ITEM"
    >
      <p :class="HOWTO_TEXT">{{ item.text }}</p>
    </ListItem>
  </List>
</template>
