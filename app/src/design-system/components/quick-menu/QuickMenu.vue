<script setup lang="ts">
// The quick menu's panel (Kit «QuickMenu», `ed-qm`), drawn only: a modal `dialog` («Menu rapido»,
// or named by `title`, the game's name without the console, shown as its head). What it does
// (the levels, Esc and B back, Home back to the game, the first focus on the chosen slot) is the
// screen's, in the app's `components/quick-menu/`. The Medium buttons in it take the veil over the
// game (`Surface.Overlay`): the one High is «Riprendi il gioco».
//
// Ridisegno 2 · 10, the package's anatomy (DS.md «QuickMenu»): `Sheet` (the phone upright, from the
// bottom, 66 %, its handle on top: a tap or a drag up shows all of it, a drag down makes it smaller
// again, or from 66 % closes the menu, `dismiss`) and `Drawer` (the side panel). Their parts, in the
// slot: QuickMenuTop, QuickMenuBody, QuickMenuBase; they share the body's scroll (qmState.ts).
// The older forms (Panel, Side, Bottom, Wide) hold QuickMenuSection, QuickMenuPages, QuickMenuFoot.
import type { HTMLAttributes } from 'vue'
import { computed, provide, ref, useId } from 'vue'
import { useDsTexts } from '@/design-system/lib/texts'
import { Surface } from '@/design-system/lib/surface'
import { cn } from '@/design-system/lib/cn'
import QuickMenuHandle from './QuickMenuHandle.vue'
import { QM_STATE, type QmMore } from './qmState'
import { QM_HEAD, QM_TITLE, QuickMenuForm, qmPanelVariants, quickMenuVariants } from './variants'

const props = withDefaults(
  defineProps<{ form?: QuickMenuForm; title?: string; class?: HTMLAttributes['class'] }>(),
  { form: QuickMenuForm.Panel },
)
const emit = defineEmits<{ dismiss: [] }>()
const expanded = defineModel<boolean>('expanded', { default: false })
const texts = useDsTexts()
const titleId = useId()

const parts = computed(
  () => props.form === QuickMenuForm.Sheet || props.form === QuickMenuForm.Drawer,
)
const sheet = computed(() => props.form === QuickMenuForm.Sheet)
const more = ref<QmMore>('none')
const scrolled = ref(false)
const seen = ref(false)
const toEnd = ref(() => {})
const toStart = ref(() => {})
provide(QM_STATE, {
  sheet,
  expanded,
  more,
  scrolled,
  seen,
  toEnd,
  toStart,
  reveal: () => {
    if (sheet.value) expanded.value = true
    toEnd.value()
  },
})
/** The screen scrolls the level shown to its start (a slot just saved climbs to the top). */
defineExpose({ toStart: () => toStart.value() })
</script>

<template>
  <div
    v-if="parts"
    role="dialog"
    aria-modal="true"
    data-slot="ed-qm"
    :data-qm="form"
    :data-surface="Surface.Overlay"
    :aria-label="texts.padMenu"
    :class="cn(qmPanelVariants({ form, expanded: sheet && expanded }), props.class)"
  >
    <QuickMenuHandle v-if="sheet" v-model="expanded" @dismiss="emit('dismiss')" />
    <slot />
  </div>
  <div
    v-else
    role="dialog"
    aria-modal="true"
    data-slot="ed-qm"
    :data-qm="form"
    :data-surface="Surface.Overlay"
    :aria-label="title ? undefined : texts.padMenu"
    :aria-labelledby="title ? titleId : undefined"
    :class="cn(quickMenuVariants({ form }), props.class)"
  >
    <div v-if="title" data-slot="ed-dialog__head" :class="QM_HEAD">
      <h2 :id="titleId" data-slot="ed-dialog__title" :class="QM_TITLE">{{ title }}</h2>
    </div>
    <slot />
  </div>
</template>
