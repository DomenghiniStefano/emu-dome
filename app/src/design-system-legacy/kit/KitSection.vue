<script setup lang="ts">
// One component on the Kit page: its name, its states side by side, then its review issues
// (KitIssue in the #review slot). Registers on the page's board (review.ts) for the index and the
// «only with issues» filter.
import { KitGroup, useKitSection } from '@/design-system-legacy/kit/review'

const props = withDefaults(defineProps<{ title: string; group?: KitGroup }>(), {
  group: KitGroup.Primitives,
})
const { entry, hidden } = useKitSection(
  () => props.title,
  () => props.group,
)
</script>

<template>
  <section
    v-show="!hidden"
    :id="entry.id"
    class="flex flex-col gap-legacy-8 border-t border-legacy-line pt-legacy-12"
  >
    <h2 class="m-legacy-0 text-legacy-heading text-legacy-ink">{{ title }}</h2>
    <div class="flex flex-wrap items-start gap-legacy-12">
      <slot />
    </div>
    <div v-if="$slots.review" class="flex flex-col gap-legacy-8">
      <slot name="review" />
    </div>
  </section>
</template>
