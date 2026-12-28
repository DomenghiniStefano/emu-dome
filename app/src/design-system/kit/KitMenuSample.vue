<script setup lang="ts">
// A block of the quick menu as the Kit cards draw their part in it (the slots, the tools, the quick
// settings): the menu's ground (`surface-high`, the drawer's padding) and a title naming the group,
// with an optional Link beside it. The slot gets the title's id, to name a group with it. Kit page
// only: the quick menu itself is drawn by QuickMenu's own card.
import { useId } from 'vue'

defineProps<{ title: string }>()
defineSlots<{ default?: (p: { titleId: string }) => unknown; link?: () => unknown }>()
const titleId = useId()
</script>

<template>
  <section
    :aria-labelledby="titleId"
    class="flex min-w-0 flex-col gap-3 rounded-2xl bg-surface-high p-5 font-sans text-ink touch:p-4 tv:p-8"
  >
    <div class="flex items-baseline justify-between gap-4">
      <h4 :id="titleId" class="m-0 text-subhead text-ink">{{ title }}</h4>
      <slot name="link" />
    </div>
    <slot :title-id="titleId" />
  </section>
</template>
