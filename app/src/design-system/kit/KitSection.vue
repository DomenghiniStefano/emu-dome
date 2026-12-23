<script setup lang="ts">
// One section of the Kit page: registers itself on the review board (review.ts), so the KitIssues
// written in its component count on it, and hides itself when the index shows only the sections
// with something to decide.
import type { Component } from 'vue'
import { useKitSection, type KitGroup } from '@/design-system/kit/review'

const props = defineProps<{ id: string; name: string; group: KitGroup; component: Component }>()
const hidden = useKitSection(props.id, props.name, props.group)
</script>

<template>
  <section v-show="!hidden" :id="id" class="flex flex-col gap-6 px-8 py-8">
    <h2 class="m-0 text-title">{{ name }}</h2>
    <component :is="component" />
  </section>
</template>
