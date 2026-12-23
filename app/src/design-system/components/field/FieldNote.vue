<script setup lang="ts">
// A field's note (Kit «Input»: `ed-field__help`, `ed-field__error`, `ed-field__warning`): help or a
// plain reason in `ink-muted`; an error or a warning in `ink` after the state's icon, never colour
// alone. The caller ties it to its control with `aria-describedby` (its `id`); Field does that.
// `as="span"` where only phrasing content may go (inside a button: a SlotTile to choose).
import { computed } from 'vue'
import { CircleX, TriangleAlert } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { NOTE_ICON, NOTE_ICON_TONE, NoteTone, noteVariants } from './variants'

const props = withDefaults(defineProps<{ tone?: NoteTone; as?: 'p' | 'span' }>(), {
  tone: NoteTone.Help,
  as: 'p',
})

const icon = computed(() =>
  props.tone === NoteTone.Error
    ? { is: CircleX, class: NOTE_ICON_TONE.error }
    : props.tone === NoteTone.Warning
      ? { is: TriangleAlert, class: NOTE_ICON_TONE.warning }
      : undefined,
)
</script>

<template>
  <component :is="as" :data-slot="`ed-field__${tone}`" :class="noteVariants({ tone })">
    <component :is="icon.is" v-if="icon" :class="cn(NOTE_ICON, icon.class)" aria-hidden="true" />
    <span v-if="icon"><slot /></span>
    <slot v-else />
  </component>
</template>
