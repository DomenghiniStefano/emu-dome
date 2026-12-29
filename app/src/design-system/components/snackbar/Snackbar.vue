<script setup lang="ts">
// One Snackbar (Kit `ed-snackbar`): its words (a Kbd in the slot after them takes the inverse
// look), an outcome in progress with the turning wheel (`busy`), an error with its icon,
// `role="alert"` and its ×, at most one action. SnackbarHost shows them one at a time; the Kit
// draws it at rest. In TV (`form`) no action and no ×: it never takes the focus.
// Ridisegno 17: `lasting`, a bar beside the host's queue that stays until its user closes it (the
// Drive push after a game): its action and its × in every form, TV included (the controller must
// reach them), the × whenever it has an action (an error, or working again after «Riprova»), and
// no `role="alert"` (the host's `status` speaks for it, never a live region inside another).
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
    lasting?: boolean
    /** Its action is a key, drawn as no button (the quick menu in TV: X is «Annulla», DS.md
     * «QuickMenu»); the words say the key. */
    keyAction?: boolean
  }>(),
  { tone: SnackbarTone.Neutral, form: SnackbarHostForm.Desk },
)
const emit = defineEmits<{ action: []; close: [] }>()

const texts = useDsTexts()
const tv = computed(() => props.form === SnackbarHostForm.Tv || props.keyAction)
const error = computed(() => props.tone === SnackbarTone.Error)
const shownAction = computed(() => (tv.value && !props.lasting ? undefined : props.action))
const closable = computed(() =>
  props.lasting ? error.value || !!props.action : error.value && !tv.value,
)
const role = computed(() => (error.value && !props.lasting ? 'alert' : undefined))
const actionClass = computed(() => snackbarActionVariants({ form: props.form }))
// Merged: a form and the bare end override the bar's own height, radius and padding.
const barClass = computed(() =>
  cn(snackbarVariants({ form: props.form, action: !!shownAction.value || closable.value })),
)
</script>

<template>
  <div data-slot="ed-snackbar" :role :class="barClass">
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
      :busy="shownAction.busy"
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
