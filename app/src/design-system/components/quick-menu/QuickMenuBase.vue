<script setup lang="ts">
// The quick menu's base (`ed-qm__base`, bundle-aggiunte 646-668), always in sight: top down what
// the screen puts in the slot (the speed on the phone on its side, the strip of slots, Carica ·
// Salva in QuickMenuActions, «Riprendi il gioco», the keys' ButtonBar). Over its line the cue,
// while the body has more out of sight: «Tira su per vedere tutto» on the sheet not yet grown,
// else «Altre voci sotto»; a press grows the sheet or scrolls the body to its end. It is no
// control of its own for a screen reader or the controller (`aria-hidden`, `tabindex -1`): the body
// scrolls under the focus. `row`: the phone on its side, Carica · Salva · Riprendi on one row.
import { computed, inject } from 'vue'
import { ChevronDown, ChevronUp } from '@lucide/vue'
import { useDsTexts } from '@/design-system/lib/texts'
import { QM_STATE } from './qmState'
import { cn } from '@/design-system/lib/cn'
import { QM_CUE, QM_CUE_ICON, qmBaseVariants } from './variants'

defineProps<{ row?: boolean }>()
const state = inject(QM_STATE, null)
const texts = useDsTexts()
const cue = computed(() => {
  if (!state || state.seen.value) return null
  const more = state.more.value
  if (more !== 'below' && more !== 'both') return null
  const pull = state.sheet.value && !state.expanded.value
  return {
    text: pull ? texts.value.qmPullUp : texts.value.qmMoreBelow,
    icon: pull ? ChevronUp : ChevronDown,
  }
})
</script>

<template>
  <div
    data-slot="ed-qm__base"
    :data-qm-row="row ? '' : undefined"
    :class="cn(qmBaseVariants({ row: !!row }))"
  >
    <button
      v-if="cue"
      type="button"
      data-slot="ed-qm__cue"
      aria-hidden="true"
      tabindex="-1"
      :class="QM_CUE"
      @click="state?.reveal()"
    >
      <component :is="cue.icon" :class="QM_CUE_ICON" aria-hidden="true" />{{ cue.text }}
    </button>
    <slot />
  </div>
</template>
