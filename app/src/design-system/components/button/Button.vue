<script setup lang="ts">
// A button (Kit «Button»): Emphasis High / Medium / Low, each with the Danger tone; a pill whose
// size follows the density. Controller and keyboard: a native <button>, so nav.ts finds it, moves
// to it spatially and clicks it on `confirm`; never a key handler of its own.
//
// - `icon`: a Lucide icon before the words, sized by the density. With `label` as well it is the
//   icon alone: `label` is its accessible name and its Tooltip (a mouse at rest, the keyboard's or
//   the controller's focus; desktop only), and the slot is not shown.
// - `count`: with `icon` and `label`, a red circle on the icon's top right corner (`ed-btn__badge`:
//   how many things are on behind it, the unread notifications, the filters on), «9+» past 9; `dot`
//   the circle alone (`ed-btn__badge--dot`). Hidden from the screen reader: `label` says the number
//   («Notifiche: 2 da leggere»). Still the square icon alone.
// - `back`: the way back of a game's details (`ed-btn--back`, a Medium «← Libreria» with
//   `arrow-left`): its own pill, none in TV (B goes back there).
// - `block`: the whole width of its container (the phone's large High).
// - `shrink`: it may get narrower than its words; a `truncate` span in the slot cuts them.
// - `busy`: the action it started is running. Width and colour stay, label and icon go transparent
//   under a turning wheel (the name stays for a screen reader), `aria-busy`; a press is dropped,
//   never queued, and it stays focused.
// - `disabled`: `aria-disabled`, never `disabled`, so it keeps its place in the Tab order and a
//   screen reader finds it; nav.ts skips it like a disabled one, so the controller never lands on
//   it. A press, Enter and Space do nothing. The reason sits outside it, at full opacity, tied with
//   `aria-describedby` (PATTERNS «Non disponibile»).
// - `aria-pressed` (the caller's): a switch that is on takes the inverse fill.
// - A key that does the same goes after the name as a Kbd in the slot, with `aria-keyshortcuts`;
//   inside a Medium the Kbd loses its fill by itself, inside a High the caller sets KbdTone.OnAccent.
//   On an icon alone it goes in the tooltip instead (`shortcut`).
import type { Component, HTMLAttributes } from 'vue'
import { computed, useAttrs } from 'vue'
import { LoaderCircle } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { iconBadgeText } from '@/design-system/components/badge/badge'
import { Tooltip, useTooltip } from '@/design-system/components/tooltip'
import {
  BUTTON_BACK_ICON,
  BUTTON_BADGE,
  BUTTON_BADGE_DOT,
  BUTTON_ICON,
  BUTTON_LABEL,
  BUTTON_SPINNER,
  ButtonEmphasis,
  ButtonSize,
  ButtonTone,
  buttonVariants,
} from './variants'

// The caller's attributes go on the <button>, all but a `title` on a labelled icon, which would
// double the tooltip.
defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    emphasis?: ButtonEmphasis
    tone?: ButtonTone
    size?: ButtonSize
    /** A Lucide icon before the words (or alone, with `label`). */
    icon?: Component
    /** Set: the icon alone (or with `count`), and this its accessible name and tooltip. */
    label?: string
    /** With `icon` and `label`: the number on the icon's corner. */
    count?: number
    /** With `icon` and `label`: the dot alone on the icon's corner. */
    dot?: boolean
    /** The whole width of its container. */
    block?: boolean
    /** The way back of a game's details (`ed-btn--back`). */
    back?: boolean
    /** Narrower than its words when its container is (a `truncate` span in the slot). */
    shrink?: boolean
    /** An icon alone: the keys that do the same, in its tooltip (with `aria-keyshortcuts`). */
    shortcut?: string[]
    busy?: boolean
    disabled?: boolean
    class?: HTMLAttributes['class']
  }>(),
  {
    emphasis: ButtonEmphasis.Medium,
    tone: ButtonTone.Neutral,
    size: ButtonSize.Medium,
  },
)
const attrs = useAttrs()

const labelled = computed(() => props.label !== undefined && props.icon !== undefined)
const badge = computed(() =>
  !labelled.value
    ? undefined
    : props.dot
      ? ''
      : props.count === undefined
        ? undefined
        : iconBadgeText(props.count),
)
const tip = useTooltip()
const tipOpen = tip.open
const tipAnchor = tip.anchor
const bound = computed(() => {
  if (!labelled.value || !('title' in attrs)) return attrs
  const { title: _title, ...rest } = attrs
  return rest
})
const listeners = computed(() => (labelled.value ? tip.on : {}))
const hidden = computed(() => (props.busy ? 'opacity-0' : undefined))

// A press while it cannot act stops here, before any listener of the caller's (a capture listener
// on the target runs first): nothing runs and nothing is queued, whatever the caller bound.
function guard(e: MouseEvent) {
  if (!props.busy && !props.disabled) return
  e.preventDefault()
  e.stopImmediatePropagation()
}
</script>

<template>
  <button
    type="button"
    data-slot="ed-btn"
    data-ring
    :data-emphasis="emphasis"
    :aria-label="labelled ? label : undefined"
    :aria-disabled="disabled ? 'true' : undefined"
    :aria-busy="busy ? 'true' : undefined"
    v-bind="bound"
    :class="
      cn(
        buttonVariants({ emphasis, tone, size, iconOnly: labelled, block, shrink, back }),
        props.class,
      )
    "
    @click.capture="guard"
    v-on="listeners"
  >
    <component
      :is="icon"
      v-if="icon"
      :class="cn(BUTTON_ICON, back && BUTTON_BACK_ICON, hidden)"
      aria-hidden="true"
    />
    <span
      v-if="badge !== undefined"
      data-slot="ed-btn__badge"
      :class="cn(dot ? BUTTON_BADGE_DOT : BUTTON_BADGE, hidden)"
      aria-hidden="true"
      >{{ badge }}</span
    >
    <span v-if="!labelled" :class="cn(BUTTON_LABEL, shrink && 'min-w-0', hidden)"><slot /></span>
    <LoaderCircle
      v-if="busy"
      data-spinner
      :class="cn(BUTTON_ICON, BUTTON_SPINNER)"
      aria-hidden="true"
    />
    <Tooltip
      v-if="labelled && tipOpen && tipAnchor && label"
      :anchor="tipAnchor"
      :text="label"
      :shortcut="shortcut"
      @close="tip.hide"
    />
  </button>
</template>
