<script setup lang="ts">
// A page reached from a Settings page (Salvataggi, Cloud): the inner page's head (the way back and
// the title; on the phone the shell's bar) with its lead under it, then the page's blocks. B and
// «Indietro» emit `close`: the caller shows again what the page was opened from.
// Controller / keyboard: the shell's nav scope; once `loaded`, the page's `data-nav-initial`
// control (else its first one) takes the focus, once, unless a row inside has it already (a
// search result's, ringed).
import { nextTick, onMounted, ref, watch } from 'vue'
import { SectionPage } from '@/design-system/components/section-page'
import { focusInitial, useNavSection } from '@/nav'

const props = withDefaults(defineProps<{ title: string; lead?: string; loaded?: boolean }>(), {
  loaded: true,
})
const emit = defineEmits<{ close: [] }>()

const root = ref<HTMLElement | null>(null)
useNavSection(root, {
  back: () => {
    emit('close')
    return true
  },
})

let focused = false
async function focusFirst() {
  if (focused || !props.loaded) return
  await nextTick()
  if (focused || !root.value) return
  focused = true
  if (!root.value.contains(document.activeElement)) focusInitial(root.value)
}
onMounted(focusFirst)
watch(() => props.loaded, focusFirst)
</script>

<template>
  <div ref="root" class="flex min-w-0 flex-col">
    <SectionPage as="div" grow :title :lead back @back="emit('close')">
      <slot />
    </SectionPage>
  </div>
</template>
