<script setup lang="ts">
// One row of the Settings (Kit «SettingRow»): the name, what it does, the control, and where the
// value comes from (three levels: Tutti i giochi → a console → a game). Drawn only: the screen
// gives the data (the catalogue's, settingRowModel.ts) and the control in the default slot, which
// gets `{ labelledby, describedby, disabled }` to name it after the row (`aria-labelledby`,
// `aria-describedby`) and to say it is unavailable (`aria-disabled`).
//
// - `layout`: the control beside the name, under it on the phone and in TV (`Beside`); beside in
//   every density (`Keep`: Switch, Button, a value); under it everywhere (`Under`: choice cards,
//   lists, an ordered choice); beside on the desktop and in TV, under it on the phone (`Action`:
//   a button that opens an editor, a file's picker, an action).
// - `as="label"`: the row is its Switch's label (a `Switch` with `labelledby`): a press anywhere on
//   it changes it, the hover and the ring on the whole row; the Switch takes the slot's `controlId`
//   (the label's `for`: a «Ripristina» before it in the row must not take the press).
// - `modified`: «Modificato» after the name and, under it, «Ripristina» or, with `resetTo` (the
//   first level above with a value), «Usa il valore di «…»» (`reset`); neither with `noReset`. `inherited`: the level the
//   value comes from («Come in «Nintendo DS»»). `locked`: why it cannot change here, after a lock;
//   the name in `ink-muted`, the control at `opacity-muted`.
// - `soon`: not there yet: «Prossimamente», name, description and control at `opacity-disabled`.
// - `badge`: a Badge after the name («Solo su questo dispositivo»).
// - `chosen`: the chosen option under the name, muted, on the phone's row that opens a list's
//   sheet (`as="label"`, its control a Select `Row`: the chevron at the right; Kit Select «Telefono»).
// - `value` (a game's summary): the game's own value under the name, `origin` the level above's
//   («Per tutti i giochi: Attivo»), and with `resetTo` the icon alone to go back to it.
// - `highlighted`: the arrival from a search, the ring on the whole row.
// Locked and not there yet are `aria-disabled` on the control, never `disabled`: a press on the row
// stops here, before the control's own listeners.
//
// TV: the row is the focus' unit. ◀ ▶ choose the previous or next of the control's choices, one
// per press (`data-nav-once`, not on a Slider, which keeps the held repeat): the arrow nav.ts hands to a roving group's radio (a Segmented's
// option, an accent circle) is taken here, before the group moves the focus only; at the group's
// ends nav.ts moves on, as everywhere. A Slider steps by itself (nav.ts). X (nav.ts's `contextmenu`
// on the focused element) resets a row that can be reset. Up and down always change row (nav.ts).
// shortcut: choice cards (ChoiceGroup) own no arrow, so in TV ◀ ▶ move between them and A chooses;
// the screen can step them through its section's `own` (cards 24 / 25).
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, useId, watch } from 'vue'
import { Lock, Undo2 } from '@lucide/vue'
import { Badge } from '@/design-system/components/badge'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import {
  SETTING_BADGE,
  SETTING_HEAD,
  SETTING_MARK,
  SETTING_ORIGIN,
  SETTING_RESET,
} from '@/design-system/components/setting'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import { neighbour } from './settingRow'
import {
  SETTING_CHOSEN,
  SETTING_LOCK,
  SETTING_REASON,
  SETTING_VALUE,
  SettingLayout,
  settingControlVariants,
  settingDescVariants,
  settingRowVariants,
  settingTextVariants,
  settingTitleVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    desc?: string
    layout?: SettingLayout
    as?: 'div' | 'label'
    modified?: boolean
    /** The first level above with a value: «Usa il valore di «…»» in place of «Ripristina». */
    resetTo?: string
    /** `modified` with no way back: «Modificato» alone, X in TV does nothing. */
    noReset?: boolean
    /** The level an inherited value comes from: «Come in «…»». */
    inherited?: string
    /** Why it cannot change at this level, after the lock. */
    locked?: string
    soon?: boolean
    badge?: string
    /** A game's summary: its own value under the name. */
    value?: string
    /** Ridisegno 25g: the chosen option under the name, muted, on the phone's row that opens the
     * sheet of a list (Kit Select «Telefono»: the control is the chevron at the right). */
    chosen?: string
    /** A summary's line under the value: the level above's value. */
    origin?: string
    highlighted?: boolean
  }>(),
  { layout: SettingLayout.Beside, as: 'div' },
)
const emit = defineEmits<{ reset: [] }>()
defineSlots<{
  default?: (p: {
    labelledby: string
    describedby?: string
    disabled: boolean
    /** The id for the control a <label> row points at (`for`): its Switch's. */
    controlId: string
  }) => unknown
}>()
const texts = useDsTexts()

const id = useId()
const ids = {
  title: `${id}-title`,
  mark: `${id}-mark`,
  chosen: `${id}-chosen`,
  soon: `${id}-soon`,
  desc: `${id}-desc`,
  origin: `${id}-origin`,
  control: `${id}-control`,
}
const summary = computed(() => props.value !== undefined)
// A summary keeps its icon beside the value in every density.
const shape = computed(() => (summary.value ? SettingLayout.Keep : props.layout))
const unavailable = computed(() => props.soon || props.locked !== undefined)
const resettable = computed(
  () => !!props.modified && !props.noReset && !unavailable.value && !summary.value,
)
const levelText = (text: string, level: string) => text.replace('{level}', level)
const resetText = computed(() =>
  props.resetTo === undefined
    ? texts.value.settingReset
    : levelText(texts.value.settingUseLevel, props.resetTo),
)
const resetName = computed(() =>
  (props.resetTo === undefined
    ? texts.value.settingResetName
    : levelText(texts.value.settingUseLevelName, props.resetTo)
  ).replace('{name}', props.title),
)
const originShown = computed(
  () =>
    props.locked !== undefined ||
    resettable.value ||
    props.inherited !== undefined ||
    props.origin !== undefined,
)
const describedby = computed(
  () =>
    [
      props.chosen !== undefined && ids.chosen,
      props.modified && !summary.value && ids.mark,
      props.soon && ids.soon,
      props.desc && ids.desc,
      originShown.value && ids.origin,
    ]
      .filter(Boolean)
      .join(' ') || undefined,
)
const fade = computed(() => (props.soon ? 'soon' : props.locked !== undefined ? 'locked' : 'none'))

const row = ref<HTMLElement | null>(null)
const control = ref<HTMLElement | null>(null)
// One step per press (`data-nav-once`) for a control that steps once; a Slider keeps the held
// direction's repeat.
const SLIDER = '[role="slider"], input[type="range"]'
const continuous = ref(false)
const readControl = () => (continuous.value = !!control.value?.querySelector(SLIDER))
onMounted(readControl)
onUpdated(readControl)

// Locked or not there yet: a press on the row (its label included) reaches neither the control nor
// the caller.
function guard(e: MouseEvent) {
  if (!unavailable.value) return
  e.preventDefault()
  e.stopImmediatePropagation()
}

// The arrows on a radio of the control: nothing while unavailable (the accent circles choose on
// them); in TV ◀ ▶ choose the next choice.
const inTv = () => !!row.value?.closest('[data-layout="tv"]')
// The key is taken only when something happens here: at an end, or with nothing to choose, it goes
// on to nav.ts (which moves on).
function keys(e: KeyboardEvent) {
  if (!(e.target instanceof Element) || !e.target.matches(RADIOS)) return
  const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
  if (dir === 0) return
  if (unavailable.value || (inTv() && stepChoice(dir))) {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
}
// X in TV: nav.ts's `contextmenu` on the focused element; a mouse's right button does not reset.
function more(e: MouseEvent) {
  if (!inTv() || !resettable.value || e.button === 2) return
  e.preventDefault()
  reset()
}

// After a reset the focus goes to the row's control (its chosen choice), when it was on the way
// back that is now gone. The caller's reset may land ticks later (the backend, then the page read
// again): the row waits for `modified` to turn false.
let resetPending = false
function reset() {
  // A game's summary (`value`) leaves the focus to its screen (DetailsSettings).
  resetPending = !summary.value && !!row.value?.contains(document.activeElement)
  emit('reset')
}
/** The focus went nowhere (the way back gone with it) or is still in this row. */
const focusHere = () => {
  const a = document.activeElement
  return !a || a === document.body || !!row.value?.contains(a)
}
watch(
  () => props.modified,
  m => {
    if (m || !resetPending) return
    resetPending = false
    if (focusHere() && !control.value?.contains(document.activeElement))
      focusTarget(control.value)?.focus()
  },
  { flush: 'post' },
)
// A row that goes while it holds the focus («Solo le modificate»: reset, or its last folder
// removed) hands it to the next row's control (the previous one's at the end), else to the page's
// nearest control still there: the first after it, or the last before it.
const CONTROLS = 'button, [href], input, select, textarea, [tabindex="0"]'
onBeforeUnmount(() => {
  const gone = row.value
  if (!gone?.contains(document.activeElement)) return
  const near = gone.nextElementSibling ?? gone.previousElementSibling
  const page = [
    ...(gone.closest('[data-slot="ed-page"]')?.querySelectorAll<HTMLElement>(CONTROLS) ?? []),
  ].filter(el => !gone.contains(el))
  const isAfter = (el: HTMLElement) =>
    !!(gone.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
  const others = [...page.filter(isAfter), ...page.filter(el => !isAfter(el)).reverse()]
  // The row leaves the DOM after this hook: the others are asked once it has.
  void nextTick(() => {
    if (!focusHere()) return
    for (const el of [focusTarget(near), ...others]) {
      if (!el?.isConnected || el.matches(':disabled')) continue
      el.focus()
      if (document.activeElement === el) return
    }
  })
})
/** Where the focus goes in `el`: its chosen choice, else its first control. */
function focusTarget(el: Element | null): HTMLElement | null {
  return (
    el?.querySelector<HTMLElement>('[aria-checked="true"], input:checked') ??
    el?.querySelector<HTMLElement>(CONTROLS) ??
    null
  )
}

// ◀ ▶ in TV over the control's choices; X resets.
const RADIOS = '[role="radio"], input[type="radio"]'
const isChosen = (el: HTMLElement) =>
  el.getAttribute('aria-checked') === 'true' || (el instanceof HTMLInputElement && el.checked)
function stepChoice(dir: -1 | 1): boolean {
  const radios = [...(control.value?.querySelectorAll<HTMLElement>(RADIOS) ?? [])].filter(
    r => !r.matches(':disabled, [aria-disabled="true"]'),
  )
  const next = neighbour(radios, radios.findIndex(isChosen), dir)
  if (!next) return false
  next.click()
  next.focus()
  return true
}
</script>

<template>
  <component
    :is="as"
    ref="row"
    data-slot="ed-setting"
    data-nav-row
    :data-nav-once="continuous ? undefined : 'x'"
    :for="as === 'label' ? ids.control : undefined"
    :class="
      settingRowVariants({
        layout: shape,
        label: as === 'label',
        unavailable,
        highlighted,
      })
    "
    @click.capture="guard"
    @keydown.capture="keys"
    @contextmenu="more"
  >
    <div
      data-slot="ed-setting__text"
      :class="cn(settingTextVariants({ top: originShown, layout: shape }))"
    >
      <div data-slot="ed-setting__head" :class="SETTING_HEAD">
        <span
          :id="ids.title"
          data-slot="ed-setting__title"
          :class="settingTitleVariants({ locked: locked !== undefined, soon })"
          >{{ title }}</span
        >
        <span
          v-if="modified && !summary"
          :id="ids.mark"
          data-slot="ed-setting__mark"
          :class="SETTING_MARK"
          >{{ texts.settingModified }}</span
        >
        <Badge v-if="soon" :id="ids.soon" :class="SETTING_BADGE">{{ texts.bindSoon }}</Badge>
        <Badge v-if="badge" :class="SETTING_BADGE">{{ badge }}</Badge>
      </div>
      <p
        v-if="chosen !== undefined"
        :id="ids.chosen"
        data-slot="ed-setting__chosen"
        :class="SETTING_CHOSEN"
      >
        {{ chosen }}
      </p>
      <p v-if="summary" data-slot="ed-setting__value" :class="SETTING_VALUE">{{ value }}</p>
      <p
        v-if="desc"
        :id="ids.desc"
        data-slot="ed-setting__desc"
        :class="settingDescVariants({ soon })"
      >
        {{ desc }}
      </p>
      <div
        v-if="originShown"
        :id="ids.origin"
        data-slot="ed-setting__origin"
        :class="SETTING_ORIGIN"
      >
        <template v-if="locked !== undefined">
          <Lock :class="SETTING_LOCK" aria-hidden="true" />
          <span :class="SETTING_REASON">{{ locked }}</span>
        </template>
        <Button
          v-else-if="resettable"
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="Undo2"
          :class="SETTING_RESET"
          :aria-label="resetName"
          @click="reset"
          >{{ resetText }}</Button
        >
        <template v-else-if="inherited !== undefined">{{
          levelText(texts.settingInherited, inherited)
        }}</template>
        <template v-else>{{ origin }}</template>
      </div>
    </div>
    <div
      ref="control"
      data-slot="ed-setting__control"
      :class="settingControlVariants({ layout: shape, fade })"
    >
      <slot
        :labelledby="ids.title"
        :describedby="describedby"
        :disabled="unavailable"
        :control-id="ids.control"
      />
      <Button
        v-if="summary && resetTo !== undefined"
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="Undo2"
        :label="resetName"
        @click="reset"
      />
    </div>
  </component>
</template>
