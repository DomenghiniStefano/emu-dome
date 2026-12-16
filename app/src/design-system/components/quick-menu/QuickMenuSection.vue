<script setup lang="ts">
// A section of the quick menu (Kit `ed-qm__sec`): its title in `subhead` («Salvataggi rapidi»,
// «Velocità», «Strumenti») naming it, and in the `link` slot the Link to the page that goes deeper
// («Tutti gli slot», «Imposta le velocità»). The slot gets the title's id, to name a group with it
// (`aria-labelledby` on ToolTiles, a ChoiceGroup).
import { useId } from 'vue'
import { QM_SEC, QM_SEC_HEAD, QM_SEC_TITLE } from './variants'

defineProps<{ title: string }>()
defineSlots<{ default?: (p: { titleId: string }) => unknown; link?: () => unknown }>()
const titleId = useId()
</script>

<template>
  <section data-slot="ed-qm__sec" :aria-labelledby="titleId" :class="QM_SEC">
    <div v-if="$slots.link" data-slot="ed-qm__head" :class="QM_SEC_HEAD">
      <h3 :id="titleId" data-slot="ed-qm__title" :class="QM_SEC_TITLE">{{ title }}</h3>
      <slot name="link" />
    </div>
    <h3 v-else :id="titleId" data-slot="ed-qm__title" :class="QM_SEC_TITLE">{{ title }}</h3>
    <slot :title-id="titleId" />
  </section>
</template>
