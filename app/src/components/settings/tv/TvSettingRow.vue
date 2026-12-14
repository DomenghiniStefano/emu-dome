<script setup lang="ts">
// One setting in TV mode (#30): a large row with the name on the left, the value on the right,
// the description under the name while the row has the focus. The same row model as the desk's
// (useSettingRow, settingRowModel.ts): the level's state, the lock with its reason (X05), the
// options this device offers. How it changes is tvSettingRow.ts's:
// - ◀ ▶ (the `tv-step` event TvSettings sends the focused row) step a short choice, a switch, a
//   slider or a colour in place; a locked row takes them and does nothing; held, they step a
//   slider along, and the others once per press (nav.ts `data-nav-once`);
// - A toggles a switch, opens the sheet of a choice (TvChoiceSheet), or runs the row's action as
//   the desk's button does (a file's picker, the Controls section, the screens editor);
// - X (a right click) resets a value changed at this level, as the desk's «Ripristina».
// A locked row stays focusable, faded, so its description can say why.
import { computed, nextTick, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronLeft, ChevronRight, LoaderCircle } from '@lucide/vue'
import {
  Button,
  ButtonFade,
  ButtonSize,
  ButtonVariant,
} from '@/design-system-legacy/components/button'
import type {
  ConsoleId,
  Preset,
  SettingEntry,
  SettingLevel,
  SettingRow,
  SettingsSchema,
  SettingValue,
} from '@/emu'
import { cn } from '@/design-system-legacy/lib/cn'
import { msg } from '@/lib/settingsModel'
import {
  chosenList,
  levelTag,
  swatchKey,
  toggleChosen,
} from '@/components/settings/settingRowModel'
import PresetConfirmDialog from '@/components/settings/PresetConfirmDialog.vue'
import { useRowChoose } from '@/components/settings/useRowChoose'
import { useSettingRow } from '@/components/settings/useSettingRow'
import TvChoiceSheet, { type SheetOption } from './TvChoiceSheet.vue'
import {
  opensSheet,
  stepOption,
  stepSlider,
  stepsOncePerPress,
  toggled,
  tvEdit,
} from './tvSettingRow'

const props = withDefaults(
  defineProps<{
    entry: SettingEntry
    row: SettingRow | undefined
    schema: SettingsSchema
    level: SettingLevel
    levelName: (level: SettingLevel) => string
    scoped: boolean
    console?: ConsoleId | null
    /** The page says once why its «Tutti i giochi» rows are grey (useSettingRow). */
    lockNote?: boolean
  }>(),
  { console: null, lockNote: true },
)
const emit = defineEmits<{
  set: [SettingValue]
  reset: []
  /** A binding list: open the Controls section. */
  open: []
  /** A row the page carries out (`video.surroundImg`'s picker, `about.lic`): useRowChoose. */
  choose: []
  /** A screen layout: open the C09 screens editor. */
  edit: []
  /** The Google account (`cloud.acct`): open the Cloud section. */
  openCloud: []
}>()

const { t, te } = useI18n()
const { key, value, state, name, desc, fileState, buttonText, options } = useSettingRow(props)
const lockTag = computed(() => (props.lockNote ? levelTag(state.value.reason) : null))
const kind = computed(() => props.entry.kind)
const edit = computed(() => tvEdit(props.entry))
const disabled = computed(() => state.value.disabled)

function set(v: SettingValue) {
  if (!disabled.value) emit('set', v)
}

// ---- The words of the value

function swatchName(hex: string): string {
  const k = swatchKey(key.value, hex)
  return te(k) ? t(k) : hex
}
const swatches = computed(() => (kind.value.type === 'colour' ? kind.value.swatches : []))
const chosenSwatch = computed(() =>
  typeof value.value === 'string' && value.value ? value.value : (swatches.value[0] ?? ''),
)
const optionText = (id: string) => options.value.find(o => o.id === id)?.text ?? id

const valueText = computed(() => {
  const k = kind.value
  const v = value.value
  switch (k.type) {
    case 'toggle':
      return t(v === true ? 'tv.value.on' : 'tv.value.off')
    case 'choice':
      return optionText(String(v ?? ''))
    case 'slider':
      return t(`settingsUi.unit.${k.unit}`, { v: Number(v ?? k.min) })
    case 'colour':
      return swatchName(chosenSwatch.value)
    case 'multi': {
      const list = chosenList(v)
      return list.length
        ? list.map(id => t(msg.option(key.value, id))).join(', ')
        : t('settingsUi.none')
    }
    case 'file':
      return fileState.value
    case 'bindings':
      return t('settingsUi.openControls')
    default:
      return buttonText.value
  }
})
/** The action of a file or action row beside its file's name («Scegli un’immagine…»). */
const actionText = computed(() =>
  kind.value.type === 'file' && buttonText.value !== valueText.value ? buttonText.value : '',
)
/** ◀ ▶ change the value in place (tvSettingRow.ts). */
const inPlace = computed(() => edit.value === 'toggle' || edit.value === 'step')
/** What A does, said by the arrow at the end: a sheet or an action follows (not on a locked
 * row, or an action with no button). */
const leadsOn = computed(() => {
  if (disabled.value) return false
  if (edit.value === 'sheet') return true
  if (edit.value !== 'run') return false
  if (kind.value.type === 'screenLayout') return true
  return kind.value.type === 'bindings' || buttonText.value !== ''
})

// ---- ◀ ▶, A, X

function step(e: CustomEvent<-1 | 1>) {
  if (edit.value !== 'toggle' && edit.value !== 'step') return
  e.preventDefault()
  if (disabled.value) return
  const dir = e.detail
  const k = kind.value
  const v = value.value
  if (k.type === 'toggle') return set(toggled(v))
  if (k.type === 'slider') {
    const next = stepSlider(Number(v ?? k.min), k, dir)
    if (next !== null) set(next)
    return
  }
  const list =
    k.type === 'colour'
      ? swatches.value.map(id => ({ id, notYet: false }))
      : options.value.map(o => ({ id: o.id, notYet: o.notYet || !!o.why }))
  const current = k.type === 'colour' ? chosenSwatch.value : String(v ?? '')
  const next = stepOption(list, current, dir)
  if (next !== null) set(next)
}

const sheet = ref(false)
const self = ref<{ $el: HTMLElement } | null>(null)
/** The preset the sheet picked, while its confirmation is open (`presets.preset`). */
const pendingPreset = ref<Preset | null>(null)
function refocus() {
  void nextTick(() => self.value?.$el.focus())
}
function closeSheet() {
  sheet.value = false
  // A preset picked: its confirmation takes the focus, and gives it back when it closes.
  if (!pendingPreset.value) refocus()
}
function closePreset() {
  pendingPreset.value = null
  refocus()
}

async function confirm() {
  if (disabled.value) return
  const k = kind.value
  if (k.type === 'toggle') return set(toggled(value.value))
  if (opensSheet(props.entry)) {
    sheet.value = true
    return
  }
  if (k.type === 'bindings') return emit('open')
  // The page asks for the console when its scope has none with two screens (Trello #111).
  if (k.type === 'screenLayout') return emit('edit')
  // A file or action row: as the desk's button does (useRowChoose).
  if (k.type === 'file' || k.type === 'action') await choose()
}
const { choose, busy: choosing } = useRowChoose(
  () => key.value,
  () => disabled.value,
  { openCloud: () => emit('openCloud'), choose: () => emit('choose') },
)

function more() {
  if (state.value.changedHere) emit('reset')
}

// ---- The sheet

const sheetOptions = computed<SheetOption[]>(() => {
  if (kind.value.type === 'colour')
    return swatches.value.map(hex => ({ id: hex, text: swatchName(hex), swatch: hex }))
  return options.value.map(o => ({
    id: o.id,
    text: o.text,
    desc: o.notYet ? `${o.desc} ${t('settingsUi.notYet')}`.trim() : o.desc,
    disabled: o.notYet || !!o.why,
  }))
})
const sheetChosen = computed(() => {
  const k = kind.value
  if (k.type === 'multi') return chosenList(value.value)
  if (k.type === 'colour') return [chosenSwatch.value]
  if (k.type === 'apply') return []
  return [String(value.value ?? '')]
})
function pickInSheet(id: string) {
  if (kind.value.type === 'apply') {
    // Never stored: the preset asks to be confirmed (the options are the `Preset` ids).
    if (!disabled.value) pendingPreset.value = id as Preset
    return
  }
  if (kind.value.type !== 'multi') return set(id)
  set(
    toggleChosen(
      chosenList(value.value),
      options.value.map(o => o.id),
      id,
    ),
  )
}

/** Under the name while focused: the description, then where an inherited value comes from. */
const note = computed(() =>
  state.value.inheritedFrom && !state.value.changedHere
    ? `${desc.value} ${t('settingsUi.sameAs', { level: props.levelName(state.value.inheritedFrom) })}`.trim()
    : desc.value,
)
</script>

<template>
  <Button
    ref="self"
    :variant="ButtonVariant.TvRow"
    :size="ButtonSize.TvRow"
    :fade="ButtonFade.None"
    class="group"
    :data-tv-step="inPlace ? '' : undefined"
    :data-nav-once="stepsOncePerPress(entry) ? 'x' : undefined"
    :aria-label="`${name}: ${valueText}`"
    :aria-description="note"
    @click="confirm"
    @contextmenu.prevent="more"
    @tv-step="step"
  >
    <span
      class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-4"
      :class="{ 'opacity-legacy-locked': disabled }"
      aria-hidden="true"
    >
      <span class="flex flex-wrap items-center gap-legacy-12">
        <span
          v-if="state.changedHere"
          class="size-legacy-8 flex-none rounded-full bg-legacy-accent-text"
          aria-hidden="true"
        ></span>
        <span class="font-legacy-medium" :class="{ 'text-legacy-ink-muted': disabled }">{{
          name
        }}</span>
        <span v-if="state.changedHere" class="text-legacy-tv-hint text-legacy-accent-text">
          {{ t('settingsUi.changed') }}
        </span>
        <!-- The desk's badge words, in the TV hint's type (the badge's own is under 18 px). -->
        <span v-if="lockTag" class="text-legacy-tv-hint text-legacy-ink-muted">{{
          t(lockTag)
        }}</span>
        <span v-if="entry.perDevice" class="text-legacy-tv-hint text-legacy-ink-muted">
          {{ t(`settingsUi.onlyHere.${schema.device}`) }}
        </span>
      </span>
      <span class="hidden text-legacy-tv-hint text-legacy-ink-muted group-focus:block">{{
        note
      }}</span>
    </span>

    <span
      class="flex max-w-[50%] flex-none items-center gap-legacy-12 text-legacy-ink-muted"
      :class="{ 'opacity-legacy-locked': disabled }"
      aria-hidden="true"
    >
      <!-- ◀ ▶ around the value while focused, where they change it (kept in place, hidden, on a
           locked row, so its value does not move). -->
      <ChevronLeft
        v-if="inPlace"
        :class="cn('invisible size-legacy-tv-glyph flex-none', !disabled && 'group-focus:visible')"
        :stroke-width="2.25"
      />
      <span
        v-if="kind.type === 'colour'"
        class="size-legacy-tv-glyph flex-none rounded-full border border-legacy-line"
        :style="{ background: chosenSwatch }"
      ></span>
      <span class="truncate text-legacy-ink group-focus:font-legacy-semibold">{{ valueText }}</span>
      <span v-if="actionText" class="truncate">{{ actionText }}</span>
      <!-- The row's action or picker is running (useRowChoose): a turning circle, as Button's. -->
      <LoaderCircle
        v-if="choosing"
        class="size-legacy-tv-glyph flex-none animate-legacy-busy-spin"
        :stroke-width="2.25"
        aria-hidden="true"
      />
      <ChevronRight
        v-if="inPlace"
        :class="cn('invisible size-legacy-tv-glyph flex-none', !disabled && 'group-focus:visible')"
        :stroke-width="2.25"
      />
      <ChevronRight
        v-else-if="leadsOn"
        class="size-legacy-tv-glyph flex-none"
        :stroke-width="2.25"
      />
    </span>
  </Button>

  <TvChoiceSheet
    v-if="sheet"
    :title="name"
    :desc="desc"
    :options="sheetOptions"
    :chosen="sheetChosen"
    :multi="kind.type === 'multi'"
    @pick="pickInSheet"
    @close="closeSheet"
  />
  <PresetConfirmDialog
    v-if="pendingPreset"
    :preset="pendingPreset"
    escape-closes
    @close="closePreset"
    @applied="closePreset"
  />
</template>
