<script setup lang="ts">
// A date and time in one field (Kit «DateTimeField»): a game's clock. `v-model` is
// `YYYY-MM-DDTHH:MM`, a local time to the minute (the settings engine's `Kind::DateTime`). A field
// box with `calendar-clock` and its parts in tabular figures, `/` and `:` in `ink-muted`, in the
// order and clock of `locale`; on Reka's DateField, one `spinbutton` per part.
//
// The field is one stop for nav.ts: its parts are out of reach (`inert`) until it is entered, so a
// d-pad step goes past it like past any control. A (`confirm`, a click), Enter or a click enters
// it on the first part (a click on the part under the pointer); then the parts own every arrow
// (nav.ts's rule for Reka's date segments): left / right move between them, up / down change the
// value, digits type into it, Tab goes to the next part. B, Esc or Enter leave it, back on the
// field; leaving it with the focus does too. The model follows as soon as it is a whole date and
// time in range; `commit` gives the value once, when the field is left.
//
// shortcut: on the phone the Kit opens Android's own date and time picker on a touch; here the
// parts are edited in place as on the desktop, until the platform's picker is wired.
import type { HTMLAttributes } from 'vue'
import { computed, nextTick, ref, shallowRef, watch, watchEffect } from 'vue'
import { CalendarDateTime } from '@internationalized/date'
import type { DateValue } from 'reka-ui'
import { DateFieldInput, DateFieldRoot } from 'reka-ui'
import { CalendarClock } from '@lucide/vue'
import { useNavSection } from '@/nav'
import { cn } from '@/design-system/lib/cn'
import { dateTimeText, parseDateTimeText } from '@/design-system/lib/dateTimeText'
import { FIELD_ICON, FieldBoxKind, fieldBoxVariants } from '@/design-system/components/fieldBox'
import { DATE_FIELD, DATE_GAP, DATE_ICON, DATE_PART, DATE_ROOT, DATE_SEP } from './variants'

const props = defineProps<{
  /** The id of the label that names it (Field's `labelId`). */
  labelledby?: string
  describedby?: string
  /** The years it accepts. */
  minYear: number
  maxYear: number
  /** The UI language (BCP 47): the parts' order and the 12 / 24-hour clock. */
  locale: string
  disabled?: boolean
  class?: HTMLAttributes['class']
}>()
const model = defineModel<string>({ required: true })
const emit = defineEmits<{
  /** The field left after an edit (B, Esc, Enter, the focus gone): its value, once, as a
   * Slider's `commit` (a caller that writes once, not at every part changed). */
  commit: [value: string]
}>()

const minValue = computed(() => new CalendarDateTime(props.minYear, 1, 1, 0, 0))
const maxValue = computed(() => new CalendarDateTime(props.maxYear, 12, 31, 23, 59))
const draft = shallowRef<DateValue | undefined>(parseDateTimeText(model.value) ?? undefined)
watch(model, v => (draft.value = parseDateTimeText(v) ?? undefined))
watch(draft, v => {
  if (!v || !('hour' in v)) return
  if (v.compare(minValue.value) < 0 || v.compare(maxValue.value) > 0) return
  const text = dateTimeText(v)
  if (text !== model.value) model.value = text
})

const box = ref<HTMLElement | null>(null)
const editing = ref(false)
watch(editing, (on, was) => {
  if (was && !on) emit('commit', model.value)
})
const parts = () => [
  ...(box.value?.querySelectorAll<HTMLElement>(
    '[data-reka-date-field-segment]:not([data-reka-date-field-segment="literal"])',
  ) ?? []),
]

function enter(part?: HTMLElement) {
  if (props.disabled || editing.value) return
  editing.value = true
  void nextTick(() => (part ?? parts()[0])?.focus())
}

function leave() {
  if (!editing.value) return
  editing.value = false
  box.value?.focus()
}

// A press while closed: the parts cannot be hit (`inert`), so the part under the pointer is found
// by its box.
function press(e: PointerEvent) {
  if (props.disabled || editing.value) return
  e.preventDefault()
  enter(
    parts().find(p => {
      const r = p.getBoundingClientRect()
      return (
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
      )
    }),
  )
}

function focusOut(e: FocusEvent) {
  if (!box.value?.contains(e.relatedTarget as Node | null)) editing.value = false
}

function done(e: KeyboardEvent) {
  e.preventDefault()
  e.stopPropagation()
  leave()
}

// B while a part has the focus leaves the field; on the field itself it goes on to the screen. The
// section has a root only while editing: nav.ts sends B to the last section with a root, so a
// screen with several fields must see only the one being edited.
const section = shallowRef<HTMLElement | null>(null)
watchEffect(() => (section.value = editing.value ? box.value : null))
useNavSection(section, { back: () => leave() })

// The literal between the date and the time (a comma, a space) is the field's gap, not text.
const isGap = (value: string) => value.trim() === '' || value.trim() === ','
</script>

<template>
  <div
    ref="box"
    data-slot="ed-datetime"
    data-ring
    role="group"
    :tabindex="disabled ? -1 : editing ? -1 : 0"
    :aria-labelledby="labelledby"
    :aria-describedby="describedby"
    :aria-disabled="disabled ? 'true' : undefined"
    :data-editing="editing || undefined"
    :class="cn(fieldBoxVariants({ kind: FieldBoxKind.Control }), DATE_FIELD, props.class)"
    @pointerdown="press"
    @click="enter()"
    @focusout="focusOut"
  >
    <CalendarClock :class="cn(FIELD_ICON, DATE_ICON)" aria-hidden="true" />
    <DateFieldRoot
      v-slot="{ segments }"
      v-model="draft"
      granularity="minute"
      :locale="locale"
      :min-value="minValue"
      :max-value="maxValue"
      :disabled="disabled"
      :aria-labelledby="labelledby"
      :inert="!editing || undefined"
      :class="DATE_ROOT"
    >
      <template v-for="(item, i) in segments" :key="`${item.part}-${i}`">
        <span v-if="item.part === 'literal' && isGap(item.value)" :class="DATE_GAP" />
        <DateFieldInput
          v-else-if="item.part === 'literal'"
          :part="item.part"
          aria-hidden="true"
          :class="DATE_SEP"
        >
          {{ item.value }}
        </DateFieldInput>
        <DateFieldInput
          v-else
          :part="item.part"
          data-ring="inner"
          :class="DATE_PART"
          @keydown.enter="done"
          @keydown.esc="done"
        >
          {{ item.value }}
        </DateFieldInput>
      </template>
    </DateFieldRoot>
  </div>
</template>
