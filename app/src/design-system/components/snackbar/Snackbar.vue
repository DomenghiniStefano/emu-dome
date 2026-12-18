<script setup lang="ts">
// One Snackbar (Kit `ed-snackbar`): its words (a Kbd in the slot after them takes the inverse
// look), an outcome in progress with the turning wheel (`busy`), an error with its icon,
// `role="alert"` and its ×, at most one action. SnackbarHost shows them one at a time; the Kit
// draws it at rest. In TV (`form`) no action and no ×: it never takes the focus.
import { computed } from 'vue'
import { CircleX, LoaderCircle, X } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { type SnackbarAction, SnackbarTone } from './snackbar'
import {
  SNACKBAR_BUSY,
  SNACKBAR_CLOSE,
  SNACKBAR_GLYPH,
  SNACKBAR_TEXT,
  SnackbarHostForm,
  snackbarActionVariants,
  snackbarIconVariants,
  snackbarVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    /** Its words; or the default slot (a Kbd before them: «Home per il menu rapido»). */
    text?: string
    tone?: SnackbarTone
    busy?: boolean
    action?: SnackbarAction
    form?: SnackbarHostForm
  }>(),
  { tone: SnackbarTone.Neutral, form: SnackbarHostForm.Desk },
)
const emit = defineEmits<{ action: []; close: [] }>()

const texts = useDsTexts()
const tv = computed(() => props.form === SnackbarHostForm.Tv)
const error = computed(() => props.tone === SnackbarTone.Error)
const shownAction = computed(() => (tv.value ? undefined : props.action))
const closable = computed(() => error.value && !tv.value)
const actionClass = computed(() => snackbarActionVariants({ form: props.form }))
// Merged: a form and the bare end override the bar's own height, radius and padding.
const barClass = computed(() =>
  cn(snackbarVariants({ form: props.form, action: !!shownAction.value || closable.value })),
)
</script>

<template>
  <div data-slot="ed-snackbar" :role="error ? 'alert' : undefined" :class="barClass">
    <span data-slot="ed-snackbar__text" :class="SNACKBAR_TEXT">
      <span
        v-if="busy || error"
        data-slot="ed-snackbar__icon"
        :class="snackbarIconVariants({ form })"
        aria-hidden="true"
      >
        <!-- The card's wheel is `loader-circle` (its README says `loader`). -->
        <LoaderCircle v-if="busy" :class="SNACKBAR_BUSY" />
        <CircleX v-else :class="SNACKBAR_GLYPH" />
      </span>
      {{ text }}<slot />
    </span>
    <Button
      v-if="shownAction"
      :emphasis="ButtonEmphasis.Low"
      :size="ButtonSize.Small"
      :class="actionClass"
      :aria-label="shownAction.name"
      @click="emit('action')"
      >{{ shownAction.label }}</Button
    >
    <Button
      v-if="closable"
      :emphasis="ButtonEmphasis.Low"
      :size="ButtonSize.Small"
      :icon="X"
      :label="texts.close"
      :class="cn(actionClass, SNACKBAR_CLOSE)"
      @click="emit('close')"
    />
  </div>
</template>
