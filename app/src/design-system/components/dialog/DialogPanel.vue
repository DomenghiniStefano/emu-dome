<script setup lang="ts">
// The Dialog's panel (Kit `ed-dialog`): head (the tone's icon, the title, a line of metadata, the
// text), an optional body (default slot: a choice, a Menu, a List, a field) and the foot (at most
// two actions and a note on why one is unavailable). Dialog puts it under Reka's DialogContent
// (`as-child`), which brings the role, the focus trap and the names; the Kit draws it at rest.
//
// - `actions`: in the desktop's order (orderActions): on the phone they take the sheet's order, and
//   the one that takes the first focus is marked `data-dialog-initial` (initialAction).
// - `locked`: no safe exit, so no × and no handle.
// - `note`: tied to every unavailable action with `aria-describedby`.
// - `thumb` slot: the phone's cover in the head (a Menu's game).
// - In the phone's landscape window, and in the basic Dialog everywhere, the head and the body
//   scroll together and only the foot stays (`ed-dialog__scroll`, UX decision 57); elsewhere that
//   wrapper has no box and the body scrolls.
// The ×, and the handle the phone's sheet is dragged away by, say `exit`.
// Ridisegno 2 · 02 (DS.md §4 «Dialog»): `form` Basic (`ed-dialog--basic`: no ×, no handle, the
// actions as text on the right, the confirmation last or, stacked, on top) or Fullscreen
// (`ed-dialog--fullscreen`: the × «Annulla» first in the head, the High action small at its end,
// no foot); `drag` gives the phone's sheet its handle (`ed-dialog--drag`, useSheetDrag), and only
// then. Its entry and exit are the package's motion classes, bare (`DialogMotion`).
// shortcut: the phone's density around it is read at mount; a density changing while a dialog is
// open keeps the order it had, until it opens again (the phone turning is followed: `size`).
import type { HTMLAttributes } from 'vue'
import { computed, nextTick, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { CircleX, TriangleAlert, X } from '@lucide/vue'
import { injectDialogRootContext } from 'reka-ui'
import { useNavScope } from '@/nav'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import { Surface } from '@/design-system/lib/surface'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { onPhone } from '@/design-system/components/overlay'
import { type DialogAction, initialAction, orderActions, orderBasicActions } from './dialog'
import { useSheetDrag } from './useSheetDrag'
import {
  DIALOG_ACTION_SHEET,
  DIALOG_BODY_FULL,
  DIALOG_CLOSE,
  DIALOG_CLOSE_SIDE,
  DIALOG_BASIC_ICONS,
  DIALOG_FOOT_BASIC,
  DIALOG_FOOT_BASIC_STACK,
  DIALOG_HEAD_ACTION,
  DIALOG_HEAD_FULL,
  DIALOG_META_FULL,
  DIALOG_TITLE_FULL,
  DialogForm,
  DialogMotion,
  DIALOG_HANDLE,
  DIALOG_HANDLE_BAR,
  DIALOG_HEAD,
  DIALOG_ICON,
  DIALOG_META,
  DIALOG_NOTE,
  DIALOG_TEXT,
  DIALOG_THUMB,
  DIALOG_TITLE,
  DIALOG_TITLES,
  DialogSize,
  DialogTone,
  dialogBodyVariants,
  dialogFootVariants,
  dialogIconVariants,
  dialogScrollVariants,
  dialogVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    text?: string
    meta?: string
    tone?: DialogTone
    /** The tone's icon (Warning, Danger); false for a confirmation that destroys. */
    icon?: boolean
    size?: DialogSize
    locked?: boolean
    actions?: readonly DialogAction[]
    /** Two actions whose labels do not fit one row: one column as wide as the longest. */
    stack?: boolean
    note?: string
    noteTone?: NoteTone
    /** Ridisegno 2 · 02: basic, full-screen or the plain window / sheet (DialogForm). */
    form?: DialogForm
    /** Ridisegno 2 · 02: the phone's sheet can be dragged by its handle (`ed-dialog--drag`): up to
     * its full height and back, down and away. Without it a sheet has no handle. */
    drag?: boolean
    class?: HTMLAttributes['class']
  }>(),
  {
    tone: DialogTone.Neutral,
    icon: true,
    size: DialogSize.Normal,
    actions: () => [],
    noteTone: NoteTone.Help,
    form: DialogForm.Sheet,
  },
)
const emit = defineEmits<{ exit: [] }>()

const texts = useDsTexts()
// Inside Reka's Dialog the title and the text take the ids its content names itself by
// (`aria-labelledby`, `aria-describedby`); drawn at rest (the Kit), their own.
const reka = injectDialogRootContext(null)
const ids = {
  title: reka?.titleId || useId(),
  text: reka?.descriptionId || useId(),
  note: useId(),
}

const ICONS = { [DialogTone.Warning]: TriangleAlert, [DialogTone.Danger]: CircleX } as const
const toneIcon = computed(() =>
  props.icon && props.tone !== DialogTone.Neutral ? ICONS[props.tone] : undefined,
)

const root = useTemplateRef<HTMLElement>('root')
const landscape = computed(() => props.size === DialogSize.Landscape)
// UX 57 scrolls the head with the body; not in a list sheet (`drag`): its focused row would open
// it with the title out of view. There the head stays, and keeps the × (no handle on its side).
const together = computed(() => landscape.value && !props.drag)
const phone = ref(false)
onMounted(() => {
  phone.value = onPhone(root.value)
})
// The sheet's order changes when the phone turns (Dialog follows it): the focused action keeps
// the focus across the move (a moved element can lose it). Only a focus inside the panel: the
// mount on an upright phone changes `sheet` too, while the focus is still on the page behind and
// about to move in (Reka's open focus), which must not be sent back there.
const sheet = computed(() => !landscape.value && phone.value)
watch(sheet, () => {
  const had = document.activeElement
  if (!(had instanceof HTMLElement) || !root.value?.contains(had)) return
  void nextTick(() => {
    if (had.isConnected && document.activeElement !== had) had.focus()
  })
})
const basic = computed(() => props.form === DialogForm.Basic)
// A row of actions with icons needs more width in TV (DIALOG_BASIC_ICONS).
const iconRow = computed(() => basic.value && props.actions.filter(a => a.icon).length > 1)
const fullscreen = computed(() => props.form === DialogForm.Fullscreen)
const ordered = computed(() =>
  basic.value
    ? orderBasicActions(props.actions, props.stack)
    : orderActions(props.actions, sheet.value),
)
const initial = computed(() => initialAction(props.actions))
// The full-screen Dialog's one action, small in its head (the others have no place there).
const headAction = computed(() =>
  fullscreen.value ? props.actions.find(a => a.emphasis === ButtonEmphasis.High) : undefined,
)
const draggable = computed(
  () => props.drag && props.form === DialogForm.Sheet && !props.locked && !landscape.value,
)
const sheetDrag = useSheetDrag(root, () => emit('exit'))

// The package's entry and exit (DialogMotion), bare on the panel: the sheet and the full-screen
// Dialog rise on the phone, everything else fades from 0.96. The entry is taken off once played
// (motion.css: «si tolgono con animationend»), so it never holds a dragged sheet's transform; the
// exit comes when Reka closes (`open` false), which waits for it. A sheet dragged away is already
// off the screen: no exit.
const rises = computed(() => sheet.value && !basic.value)
const entered = ref(false)
const motion = computed(() => {
  if (reka && !reka.open.value) {
    if (sheetDrag.dropped.value) return undefined
    return rises.value ? DialogMotion.ExitSheet : DialogMotion.ExitDialog
  }
  if (sheetDrag.settling.value) return DialogMotion.Settle
  if (entered.value) return undefined
  return rises.value ? DialogMotion.EnterSheet : DialogMotion.EnterDialog
})
function played(e: AnimationEvent) {
  if (e.target === e.currentTarget && reka?.open.value !== false) entered.value = true
}

// Closing (Reka's `open` false while its exit plays), it takes no more presses: an action pressed
// twice runs once, and B after a confirm does not run the way out too.
const closing = () => !!reka && !reka.open.value
function press(action: DialogAction) {
  if (!closing()) action.run()
}
function exit() {
  if (!closing()) emit('exit')
}

// Open (inside Reka's Dialog), it is a nav scope (nav.ts): the steps stay inside it, and B is the
// safe exit; with none (`locked`), B does nothing, and the screen behind gets nothing either.
if (reka) useNavScope(root, { back: () => void (props.locked || exit()) })
</script>

<template>
  <div
    ref="root"
    data-slot="ed-dialog"
    tabindex="-1"
    :data-surface="Surface.Overlay"
    :class="
      cn(
        dialogVariants({ size, drag: draggable, form }),
        iconRow && DIALOG_BASIC_ICONS,
        motion,
        props.class,
      )
    "
    :style="sheetDrag.style.value"
    @animationend="played"
  >
    <span
      v-if="draggable"
      data-slot="ed-dialog__handle"
      :class="DIALOG_HANDLE"
      aria-hidden="true"
      @pointerdown="sheetDrag.start"
    >
      <span :class="DIALOG_HANDLE_BAR" />
    </span>
    <div
      data-slot="ed-dialog__scroll"
      :class="cn(dialogScrollVariants({ landscape: together, basic }))"
    >
      <div data-slot="ed-dialog__head" :class="fullscreen ? DIALOG_HEAD_FULL : DIALOG_HEAD">
        <!-- The full-screen Dialog's way out, first in its head: the × «Annulla». -->
        <Button
          v-if="fullscreen && !locked"
          :emphasis="ButtonEmphasis.Low"
          :icon="X"
          :label="texts.dialogCancel"
          :class="DIALOG_HEAD_ACTION"
          @click="exit"
        />
        <span v-if="$slots.thumb" data-slot="ed-dialog__thumb" :class="DIALOG_THUMB"
          ><slot name="thumb"
        /></span>
        <span v-if="toneIcon" data-slot="ed-dialog__icon" :class="dialogIconVariants({ tone })">
          <component :is="toneIcon" :class="DIALOG_ICON" aria-hidden="true" />
        </span>
        <div data-slot="ed-dialog__titles" :class="DIALOG_TITLES">
          <h2
            :id="ids.title"
            data-slot="ed-dialog__title"
            :class="fullscreen ? DIALOG_TITLE_FULL : DIALOG_TITLE"
          >
            {{ title }}
          </h2>
          <p
            v-if="meta"
            data-slot="ed-dialog__meta"
            :class="fullscreen ? DIALOG_META_FULL : DIALOG_META"
          >
            {{ meta }}
          </p>
          <p v-if="text" :id="ids.text" data-slot="ed-dialog__text" :class="DIALOG_TEXT">
            {{ text }}
          </p>
          <!-- Ridisegno 17: several texts and a meta after them (G02: the file, why, the path), in
             the titles' column; they describe the Dialog. -->
          <div
            v-if="$slots.texts"
            :id="text ? undefined : ids.text"
            data-slot="ed-dialog__texts"
            :class="DIALOG_TITLES"
          >
            <slot name="texts" />
          </div>
        </div>
        <!-- The full-screen Dialog's one action, small, at the end of its head. -->
        <Button
          v-if="headAction"
          :emphasis="ButtonEmphasis.High"
          :size="ButtonSize.Small"
          :tone="headAction.tone"
          :icon="headAction.icon"
          :disabled="headAction.disabled"
          :busy="headAction.busy"
          :aria-describedby="headAction.disabled && note ? ids.note : undefined"
          :data-dialog-initial="headAction === initial?.action ? initial.why : undefined"
          :class="DIALOG_HEAD_ACTION"
          @click="press(headAction)"
          >{{ headAction.label }}</Button
        >
        <Button
          v-if="!locked && form === DialogForm.Sheet"
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="X"
          :label="texts.close"
          data-slot="ed-dialog__close"
          :class="cn(DIALOG_CLOSE, landscape && drag && DIALOG_CLOSE_SIDE)"
          @click="exit"
        />
      </div>
      <div
        v-if="$slots.default"
        :id="text || $slots.texts ? undefined : ids.text"
        data-slot="ed-dialog__body"
        :class="
          cn(dialogBodyVariants({ landscape: together, basic }), fullscreen && DIALOG_BODY_FULL)
        "
      >
        <slot />
      </div>
    </div>
    <!-- The full-screen Dialog has no foot: the reason its action is unavailable under the body. -->
    <div
      v-if="fullscreen && note"
      data-slot="ed-dialog__note"
      :role="noteTone === NoteTone.Error ? 'alert' : undefined"
    >
      <FieldNote :id="ids.note" :tone="noteTone">{{ note }}</FieldNote>
    </div>
    <div
      v-else-if="!fullscreen && (ordered.length || note)"
      data-slot="ed-dialog__foot"
      :class="
        basic
          ? stack
            ? DIALOG_FOOT_BASIC_STACK
            : DIALOG_FOOT_BASIC
          : dialogFootVariants({ stack, landscape })
      "
    >
      <!-- The Kit's `ed-dialog__note` is `ed-field__help`'s look (bundle.css: caption, ink-muted,
           no margin), and a warning note `ed-field__warning`: FieldNote draws both. -->
      <div
        v-if="note"
        data-slot="ed-dialog__note"
        :role="noteTone === NoteTone.Error ? 'alert' : undefined"
        :class="DIALOG_NOTE"
      >
        <FieldNote :id="ids.note" :tone="noteTone">{{ note }}</FieldNote>
      </div>
      <Button
        v-for="action in ordered"
        :key="action.label"
        :emphasis="action.emphasis"
        :tone="action.tone"
        :icon="action.icon"
        :disabled="action.disabled"
        :busy="action.busy"
        :aria-describedby="action.disabled && note ? ids.note : undefined"
        :data-dialog-initial="action === initial?.action ? initial.why : undefined"
        :class="landscape || basic ? undefined : DIALOG_ACTION_SHEET"
        @click="press(action)"
        >{{ action.label }}</Button
      >
    </div>
  </div>
</template>
