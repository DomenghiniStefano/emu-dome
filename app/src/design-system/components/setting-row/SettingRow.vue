<script setup lang="ts">
// One row of the Settings (Kit «SettingRow»): the name, what it does, the control, and where the
// value comes from (three levels: Tutti i giochi → a console → a game). Drawn only: the screen
// gives the data (the catalogue's, settingRowModel.ts) and the control in the default slot, which
// gets `{ labelledby, describedby, disabled }` to name it after the row (`aria-labelledby`,
// `aria-describedby`) and to say it is unavailable (`aria-disabled`).
//
// - `layout`: the control beside the name, under it on the phone and in TV (`Beside`); beside in
//   every density (`Keep`: Switch, Button, a value); under it everywhere (`Under`: choice cards,
//   lists, an ordered choice).
// - `as="label"`: the row is its Switch's label (a `Switch` with `labelledby`): a press anywhere on
//   it changes it, the hover and the ring on the whole row; the Switch takes the slot's `controlId`
//   (the label's `for`: a «Ripristina» before it in the row must not take the press).
// - `modified`: «Modificato» after the name and, under it, «Ripristina» or, with `resetTo` (the
//   first level above with a value), «Usa il valore di «…»» (`reset`). `inherited`: the level the
//   value comes from («Come in «Nintendo DS»»). `locked`: why it cannot change here, after a lock;
//   the name in `ink-muted`, the control at `opacity-muted`.
// - `soon`: not there yet: «Prossimamente», name, description and control at `opacity-disabled`.
// - `badge`: a Badge after the name («Solo su questo dispositivo»).
// - `value` (a game's summary): the game's own value under the name, `origin` the level above's
//   («Per tutti i giochi: Attivo»), and with `resetTo` the icon alone to go back to it.
// - `highlighted`: the arrival from a search, the ring on the whole row.
// Locked and not there yet are `aria-disabled` on the control, never `disabled`: a press on the row
// stops here, before the control's own listeners.
//
// TV: the row is the focus' unit. ◀ ▶ choose the previous or next of the control's choices, one
// per press (`data-nav-once`): the arrow nav.ts hands to a roving group's radio (a Segmented's
// option, an accent circle) is taken here, before the group moves the focus only; at the group's
// ends nav.ts moves on, as everywhere. A Slider steps by itself (nav.ts). X (nav.ts's `contextmenu`
// on the focused element) resets a row that can be reset. Up and down always change row (nav.ts).
// shortcut: choice cards (ChoiceGroup) own no arrow, so in TV ◀ ▶ move between them and A chooses;
// the screen can step them through its section's `own` (cards 24 / 25).
import { computed, nextTick, ref, useId } from 'vue'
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
    /** The level an inherited value comes from: «Come in «…»». */
    inherited?: string
    /** Why it cannot change at this level, after the lock. */
    locked?: string
    soon?: boolean
    badge?: string
    /** A game's summary: its own value under the name. */
    value?: string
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
  desc: `${id}-desc`,
  origin: `${id}-origin`,
  control: `${id}-control`,
}
const summary = computed(() => props.value !== undefined)
// A summary keeps its icon beside the value in every density.
const shape = computed(() => (summary.value ? SettingLayout.Keep : props.layout))
const unavailable = computed(() => props.soon || props.locked !== undefined)
const resettable = computed(() => !!props.modified && !unavailable.value && !summary.value)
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
      props.modified && !summary.value && ids.mark,
      props.desc && ids.desc,
      originShown.value && ids.origin,
    ]
      .filter(Boolean)
      .join(' ') || undefined,
)
const fade = computed(() => (props.soon ? 'soon' : props.locked !== undefined ? 'locked' : 'none'))

// A row that is a <label> holds phrasing content: its two columns are <span>s (as the Kit writes it).
const part = computed(() => (props.as === 'label' ? 'span' : 'div'))
const row = ref<HTMLElement | null>(null)
const control = ref<HTMLElement | null>(null)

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
function keys(e: KeyboardEvent) {
  if (!(e.target instanceof Element) || !e.target.matches(RADIOS)) return
  const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
  const mine = unavailable.value ? e.key.startsWith('Arrow') : dir !== 0 && inTv()
  if (!mine) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (dir !== 0 && !unavailable.value) stepChoice(dir)
}
// X in TV.
function more(e: MouseEvent) {
  if (!inTv() || !resettable.value) return
  e.preventDefault()
  void reset()
}

// After a reset the focus goes to the row's control (its chosen choice), when it was on the way
// back that is now gone.
async function reset() {
  const fromRow = !!row.value?.contains(document.activeElement)
  emit('reset')
  await nextTick()
  if (fromRow && !control.value?.contains(document.activeElement)) controlTarget()?.focus()
}
function controlTarget(): HTMLElement | null {
  return (
    control.value?.querySelector<HTMLElement>(
      '[aria-checked="true"], input:checked, button, input, [tabindex="0"]',
    ) ?? null
  )
}

// ◀ ▶ in TV over the control's choices; X resets.
const RADIOS = '[role="radio"], input[type="radio"]'
const isChosen = (el: HTMLElement) =>
  el.getAttribute('aria-checked') === 'true' || (el instanceof HTMLInputElement && el.checked)
function stepChoice(dir: -1 | 1) {
  const radios = [...(control.value?.querySelectorAll<HTMLElement>(RADIOS) ?? [])].filter(
    r => !r.matches(':disabled, [aria-disabled="true"]'),
  )
  const next = neighbour(radios, radios.findIndex(isChosen), dir)
  if (!next) return
  next.click()
  next.focus()
}
</script>

<template>
  <component
    :is="as"
    ref="row"
    data-slot="ed-setting"
    data-nav-once="x"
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
    <component
      :is="part"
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
        <Badge v-if="soon" :class="SETTING_BADGE">{{ texts.bindSoon }}</Badge>
        <Badge v-if="badge" :class="SETTING_BADGE">{{ badge }}</Badge>
      </div>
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
    </component>
    <component
      :is="part"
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
    </component>
  </component>
</template>
