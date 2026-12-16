<script setup lang="ts">
// The Kit page's index (as the old Kit's): every section by the Kit's groups, with how many issues
// are still open under it, the total, and the filter that shows only the sections with something
// to decide. A press scrolls to the section (no anchor: the page's hash is `#kit`, which main.ts
// reads).
import { computed } from 'vue'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { KIT_GROUP_TITLES, KitGroup, type KitSectionEntry } from '@/design-system/kit/review'

const props = defineProps<{ sections: KitSectionEntry[] }>()
const onlyOpen = defineModel<boolean>('onlyOpen', { required: true })

const filter = computed({
  get: () => (onlyOpen.value ? 'open' : 'all'),
  set: v => (onlyOpen.value = v === 'open'),
})
const groups = computed(() =>
  Object.values(KitGroup)
    .map(group => ({
      group,
      title: KIT_GROUP_TITLES[group],
      sections: props.sections.filter(s => s.group === group && (!onlyOpen.value || s.open > 0)),
    }))
    .filter(g => g.sections.length > 0),
)
const totalOpen = computed(() => props.sections.reduce((n, s) => n + s.open, 0))
const go = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' })
</script>

<template>
  <nav aria-label="Indice" class="flex flex-col gap-3 px-8 pt-6">
    <div class="flex flex-wrap items-center gap-3">
      <h2 class="m-0 text-heading">Revisione</h2>
      <Badge :tone="totalOpen > 0 ? BadgeTone.Warning : BadgeTone.Success"
        >{{ totalOpen }} da decidere</Badge
      >
      <Segmented v-model="filter" label="Filtro della revisione">
        <SegmentedItem value="all">Tutte le sezioni</SegmentedItem>
        <SegmentedItem value="open">Con problemi</SegmentedItem>
      </Segmented>
    </div>
    <div class="flex flex-wrap gap-x-8 gap-y-3">
      <div v-for="g in groups" :key="g.group" class="flex flex-col gap-1">
        <h3 class="m-0 text-caption text-ink-muted">{{ g.title }}</h3>
        <div class="flex max-w-xs flex-wrap gap-x-3 gap-y-1">
          <a
            v-for="s in g.sections"
            :key="s.id"
            :href="`#kit/${s.id}`"
            class="inline-flex items-center gap-1 text-label text-accent-text"
            @click.prevent="go(s.id)"
            >{{ s.title }}<Badge v-if="s.open > 0" :count="s.open"
          /></a>
        </div>
      </div>
    </div>
  </nav>
</template>
