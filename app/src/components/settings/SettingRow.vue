<script setup lang="ts">
// One setting on a settings page, on the Kit's SettingRow (Ridisegno 24; Screens r11
// «Controlli di riga», «Livelli delle impostazioni», «Righe che aprono gli editor»): the name,
// what it does, the control for its kind, and its state at the page's level, which the Kit row
// draws: «Modificato» with «Ripristina» or «Usa il valore di «…»», «Come in «…»», the lock with
// why it cannot change here, «Prossimamente», a Badge for a row of one device only, the ring of
// a search's arrival. A row that leads to another place (a binding list, a jump, the Google
// account) is a ListItem `--jump` instead (rowJumps.ts).
// Each kind's control is the Kit's (Switch, Segmented or, where its options do not fit on the
// phone, RadioGroup, Select (the sheet on the phone), Slider (with marks for the speeds),
// DateTimeField, Input, the accent circles, SettingOrder, choice cards); file / action rows keep
// their own parts, and the game folders are a summary row (SettingFolders, #471)
// (Ridisegno 25). The state is settingRowModel.ts's, the words useSettingRow's. The quick menu and
// the Controls and Cloud sections render rows too: these props and events are theirs as well.
import { computed, inject, ref, watch } from 'vue'
import { useI18n, type MessageKey } from '@/i18n/typed'
import { Badge } from '@/design-system/components/badge'
import { Button, ButtonSize } from '@/design-system/components/button'
import { DateTimeField } from '@/design-system/components/date-time-field'
import { Input } from '@/design-system/components/input'
import { Link, LinkPlacement } from '@/design-system/components/link'
import { ListItem, ListItemTrail } from '@/design-system/components/list'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { Select, SelectForm } from '@/design-system/components/select'
import {
  SettingLayout,
  SettingOrder,
  SettingRow,
  Swatches,
} from '@/design-system/components/setting-row'
import { Slider } from '@/design-system/components/slider'
import { Switch } from '@/design-system/components/switch'
import { Text } from '@/design-system/components/text'
import TvDialogHints from '@/components/shell/TvDialogHints.vue'
import { ACCENT_IDS, accentId } from '@/design-system/lib/accent'
import { useDsTexts } from '@/design-system/lib/texts'
import type {
  ConsoleId,
  Preset,
  SettingEntry,
  SettingLevel,
  SettingRow as SettingRowData,
  SettingsSchema,
  SettingValue,
} from '@/emu'
import SettingCards from './SettingCards.vue'
import SettingFileAction from './SettingFileAction.vue'
import PresetConfirmDialog from './PresetConfirmDialog.vue'
import SettingFolders from './SettingFolders.vue'
import { LIT_ROW } from './litRow'
import { rowActionIcon } from './rowActionIcon'
import { nearestStop } from './sliderStops'
import { jumpPlace, opensCloud } from './rowJumps'
import { msg } from '@/lib/settingsModel'
import { chosenList, onlyHere, swatchKey } from './settingRowModel'
import { useRowChoose } from './useRowChoose'
import { useSegmentsFit } from './useSegmentsFit'
import { useSettingRow } from './useSettingRow'

const props = defineProps<{
  entry: SettingEntry
  row: SettingRowData | undefined
  schema: SettingsSchema
  level: SettingLevel
  /** «Tutti i giochi», «Giochi Nintendo DS»…: the words of the scope bar for a level. */
  levelName: (level: SettingLevel) => string
  /** The page offers more than one level (scope bar shown). */
  scoped: boolean
  /** The console of the scope being edited (none at «Tutti i giochi»). */
  console?: ConsoleId | null
  /** `video.surround` (its «Immagine tua» tile): the page's `video.surroundImg` row, for the
   * chosen image's thumbnail. */
  imageRow?: SettingRowData
  /** Quick menu: no per-row reset or «Come in …» (the bar at the bottom handles the changes). */
  compact?: boolean
  /** Instead of the setting's name (OpeningLayoutRow draws one choice over a list's key). */
  title?: string
  /** Shown instead of the description («Impostazioni più usate»: the page the setting is on). */
  sub?: string
  /** A note after the description, never in place of it or of the lock line (the quick menu's
   * «Vale dalla prossima apertura del gioco»). */
  note?: string
  /** The arrival from a search: the ring on the whole row. */
  highlighted?: boolean
  /** «Impostazioni più usate» (`ed-setting--go`): the page the whole row opens, named. */
  go?: string
  /** Locked from outside the settings, with this reason (useSettingRow `held`). */
  held?: MessageKey | null
  /** Whoever draws the row opens Video on `openVideo`: «Effetto schermo» on the Compatible
   * method then says so with the link to it, in place of the lock line. */
  videoLink?: boolean
}>()
const emit = defineEmits<{
  set: [SettingValue]
  reset: []
  /** A binding list (`pad.remap`, `pad.combos`): open «Controller e tastiera», where it is edited. */
  open: []
  /** A file row with a backend (`video.surroundImg`): open its picker at the page's scope; a
   * link row the page opens (`about.lic`): open it. */
  choose: []
  /** A screen layout (`screens.custom`): open the C09 screens editor at the page's scope; the
   * touch controls (`touch.tedit`): the C06 editor for the page's console. */
  edit: []
  /** The Google account and its space (#31): open the Cloud section, where it is signed in / out. */
  openCloud: []
  /** `go`: the row's page picked. */
  go: []
  /** «Effetto schermo» on the Compatible method: open Video, where the method is chosen. */
  openVideo: []
}>()

const { t, te, locale } = useI18n()
const texts = useDsTexts()
/** The row a search result opened, on a view Settings hosts (litRow.ts). */
const litRow = inject(LIT_ROW, null)
const {
  key,
  value,
  state,
  name: keyName,
  desc,
  locked,
  soon,
  fileState,
  noFile,
  buttonText,
  options,
  thumb,
} = useSettingRow(props)
const name = computed(() => props.title ?? keyName.value)
const kind = computed(() => props.entry.kind)
/** The icon on the row's own button (rowActionIcon.ts, #104). */
const actionIcon = computed(() => rowActionIcon(kind.value, key.value))
/** r11 «Informazioni»: the version stands in the control's place, not under the name. */
const version = computed(() => (key.value === 'about.ver' ? desc.value : undefined))
const disabled = computed(() => state.value.disabled)
/** «Effetto schermo» on the Compatible method (a11-204): each card says what it needs, and where
 * the way to Video works (`videoLink`) the row says why in its description, with it. Elsewhere
 * (the quick menu) the lock line stays. */
const effectsOff = computed(
  () =>
    !props.compact &&
    key.value === 'fx.fxpick' &&
    state.value.reason === 'settingsUi.lockedNeedsNative',
)
const linked = computed(() => effectsOff.value && !!props.videoLink)
/** The place a `--jump` row leads to (rowJumps.ts). */
const jump = computed(() => jumpPlace(props.entry))
/** A row of this device only: «Solo su questo telefono». */
const badge = computed(() =>
  onlyHere(props.entry, props.schema) ? t(`settingsUi.onlyHere.${props.schema.device}`) : undefined,
)

const KEEP_FILES: ReadonlySet<string> = new Set(['fx.fxfile', 'video.surroundImg'])
/** Still to come, drawn as its «Prossimamente» Badge alone, no faded button (r11 «Salvataggi»:
 * «Cartella dei salvataggi»). */
const BADGE_ONLY: ReadonlySet<string> = new Set(['saves.savedir'])
const badgeOnly = computed(() => state.value.notYet && BADGE_ONLY.has(props.entry.key))
const layout = computed(() => {
  const k = kind.value
  // Nothing in the control's place: no band for it under the name on the phone.
  if (badgeOnly.value) return SettingLayout.Keep
  if ((k.type === 'choice' && k.style === 'cards') || k.type === 'apply') return SettingLayout.Under
  if (k.type === 'multi') return SettingLayout.Under
  // «Informazioni» (r11): the value and the buttons beside the name on the phone too.
  if (k.type === 'toggle' || props.entry.page === 'about') return SettingLayout.Keep
  // A button: under the name on the phone (r11 «Righe che aprono gli editor» -p).
  if (k.type === 'screenLayout' || k.type === 'touchLayout') return SettingLayout.Action
  // «Esporta…» stays beside its name on the phone too (r11 «Preimpostazioni» -p; now the end of
  // «Generale»).
  if (k.type === 'action' && props.entry.key.startsWith('presets.')) return SettingLayout.Keep
  // The effect file too (r11 «Effetti schermo» -p), unless it says why it is locked: then the
  // button goes under, or the reason wraps a word per line. The background image goes under its
  // name on the phone (a11-009, 035): its words do not fit beside it at 360.
  if (props.entry.key === 'fx.fxfile')
    return state.value.reason ? SettingLayout.Action : SettingLayout.Keep
  if (k.type === 'file' || k.type === 'action') return SettingLayout.Action
  return SettingLayout.Beside
})

function set(v: SettingValue) {
  if (!disabled.value) emit('set', v)
}

/** A date and time being edited: written once, when the field is left (as before the Kit); shown
 * until the value read back replaces it. */
const dateDraft = ref<string | null>(null)
/** An ordered choice's Dialog is open. */
const ordering = ref(false)
watch(value, () => (dateDraft.value = null))
function commitDate(v: string) {
  if (v !== String(value.value ?? '')) set(v)
  else dateDraft.value = null
}

/** The preset a card asked for, while its confirmation is open (`presets.preset`). */
const pendingPreset = ref<Preset | null>(null)
function askPreset(id: string) {
  // The options of `presets.preset` are the `Preset` ids (Rust's `Preset`).
  if (!disabled.value) pendingPreset.value = id as Preset
}

/** A file or action row's button (useRowChoose): here, or the page's. */
const { choose, busy: choosing } = useRowChoose(
  () => key.value,
  () => disabled.value,
  { openCloud: () => emit('openCloud'), choose: () => emit('choose') },
)
/** A `--jump` row's press: the Controls section for a binding list, else its own way there. */
function follow() {
  if (kind.value.type === 'bindings') emit('open')
  else void choose()
}

/** An option's words; a value outside the options (an older catalogue's) is shown as it is. */
const optionText = (id: SettingValue | null | undefined) =>
  options.value.find(o => o.id === id)?.text ?? String(id ?? '')

/** Ordered options (the speeds) on a slider with a mark each, the value the option's id; the
 * quick menu draws them as segments (its frames, r06 «G16 · Velocità»). */
const marks = computed(
  () => kind.value.type === 'choice' && kind.value.style === 'marks' && !props.compact,
)
const storedMark = computed(() => options.value.findIndex(o => o.id === value.value))
/** The mark under the thumb while it is dragged, until the change ends; then the stored value's,
 * so a refused change goes back to it, as a Switch does. */
const markDraft = ref<number | null>(null)
const markAt = computed(() => markDraft.value ?? Math.max(0, storedMark.value))
/** The words beside it: the mark's option, the stored value's own (a value outside the options
 * shown as it is) while nothing is dragged. */
const markText = computed(() =>
  markDraft.value === null ? optionText(value.value) : (options.value[markDraft.value]?.text ?? ''),
)
function setMark(i: number) {
  markDraft.value = null
  const o = options.value[i]
  if (o && o.id !== value.value) set(o.id)
}
/** A slider that offers only some values (the DS clock's days): it moves over their positions. */
const stops = computed(() =>
  kind.value.type === 'slider' && kind.value.values.length ? kind.value.values : null,
)
const stopDraft = ref<number | null>(null)
const stopAt = computed(
  () => stopDraft.value ?? nearestStop(stops.value ?? [], Number(value.value ?? 0)),
)
function setStop(i: number) {
  stopDraft.value = null
  const v = stops.value?.[i]
  if (v !== undefined && v !== value.value) set(v)
}
/** A short choice the frames draw as a sheet on the phone (a11-214). */
const SHEET_ON_PHONE: ReadonlySet<string> = new Set(['saves.autoq'])
/** A list on the phone is the Kit's phone row (Select «Telefono», r11 «Proporzioni» -p): the name,
 * the chosen option muted under it, the chevron at the right, a press anywhere on the row opens
 * the sheet of its options; the description and the row's state stay where the row puts them. The
 * quick menu keeps its list (its frames draw no sheet). */
const sheet = computed(
  () =>
    props.schema.device === 'phone' &&
    !props.compact &&
    kind.value.type === 'choice' &&
    (kind.value.style === 'list' || SHEET_ON_PHONE.has(key.value)),
)
/** A short choice: side by side, or one per line where the phone has no room (useSegmentsFit). */
const segments = computed(
  () =>
    !sheet.value &&
    kind.value.type === 'choice' &&
    (kind.value.style === 'segments' || (kind.value.style === 'marks' && !!props.compact)),
)
const dsRow = ref<{ $el: HTMLElement } | null>(null)
const segmentsFit = useSegmentsFit(
  dsRow,
  () => segments.value && props.schema.device === 'phone',
  () => options.value.map(o => o.text).join('\n'),
)

/** The line the frames draw on a sheet, under its title (a11-214). */
const sheetNote = computed(() =>
  key.value === 'saves.autoq' ? t('settingsUi.autoqSheet') : undefined,
)

/** The phone row's line under the name (a11-007, a11-037): the chosen option alone, the
 * description left out, «· vale dal prossimo avvio di un gioco» after it on a row read when a game
 * starts (`nextGame`). */
const chosenLine = computed(() =>
  [optionText(value.value), props.entry.nextGame ? t('settingsUi.nextGameShort') : '']
    .filter(Boolean)
    .join(' · '),
)
const selectOptions = computed(() =>
  options.value.map(o => ({ value: o.id, label: o.text, disabled: !!o.why })),
)
const orderOptions = computed(() => options.value.map(o => ({ value: o.id, label: o.text })))
/** The accent circles: the Kit's accent ids for the catalogue's swatches, in the same order. The
 * one colour row is `general.accent`, whose swatches are the Kit's five accents (accent.ts). */
const swatches = computed(() => (kind.value.type === 'colour' ? kind.value.swatches : []))
const swatchOptions = computed(() =>
  swatches.value.flatMap((hex, i) => {
    const id = ACCENT_IDS[i]
    if (!id) return []
    const k = swatchKey(key.value, hex)
    return [{ value: id, label: te(k) ? t(k) : hex }]
  }),
)
const swatchValue = computed(() => accentId(value.value))
function setSwatch(id: string) {
  const hex = swatches.value[ACCENT_IDS.indexOf(id as (typeof ACCENT_IDS)[number])]
  if (hex) set(hex)
}
</script>

<template>
  <!-- A jump row (ListItem `--jump`): why it is locked in its sub (the Kit's place for the
       reason), «Prossimamente» and the device's Badge in its tail. -->
  <!-- The game folders: their summary and «Gestisci cartelle», which opens their page (#471). -->
  <SettingFolders
    v-if="kind.type === 'folders'"
    :setting-key="key"
    :title="name"
    :folders="chosenList(value)"
    :modified="state.changedHere && !compact"
    :disabled="disabled"
    @manage="emit('choose')"
  />
  <ListItem
    v-else-if="jump"
    :data-setting-key="key"
    :title="name"
    :sub="locked ?? sub ?? desc"
    :trail="ListItemTrail.Jump"
    :section="t(`shell.${jump}`)"
    :disabled="disabled || compact"
    @click="follow"
  >
    <template v-if="soon || badge" #trail>
      <Badge v-if="soon">{{ texts.bindSoon }}</Badge>
      <!-- r11 «Cloud» -p: none on the phone, where it would cut the row's name. -->
      <Badge v-if="badge" :class="opensCloud(key) ? 'touch:hidden' : undefined">{{ badge }}</Badge>
    </template>
  </ListItem>
  <SettingRow
    v-else
    ref="dsRow"
    :data-setting-key="key"
    :as="kind.type === 'toggle' || sheet ? 'label' : 'div'"
    :layout="sheet ? SettingLayout.Keep : layout"
    :title="name"
    :chosen="sheet ? chosenLine : undefined"
    :desc="
      sub ?? (version || sheet ? undefined : [desc, note].filter(Boolean).join(' · ') || undefined)
    "
    :modified="state.changedHere && !compact"
    :no-reset="state.noReset"
    :reset-to="state.fallback ? levelName(state.fallback) : undefined"
    :inherited="
      state.inheritedFrom && !state.changedHere && !compact
        ? levelName(state.inheritedFrom)
        : undefined
    "
    :locked="linked ? undefined : locked"
    :soon="soon"
    :badge="badge"
    :highlighted="highlighted || (!!litRow && litRow === entry.key)"
    :go="go"
    @reset="emit('reset')"
    @go="emit('go')"
  >
    <template v-if="linked" #desc>
      {{ t(`settingsUi.effectsOff.${schema.device}`) }}
      <span class="block">
        <Link :placement="LinkPlacement.Standalone" @click="emit('openVideo')">{{
          t(msg.page('video'))
        }}</Link>
      </span>
    </template>
    <template #default="p">
      <Text v-if="version" as="span" data-slot="ed-setting__value">{{ version }}</Text>
      <Switch
        v-else-if="kind.type === 'toggle'"
        :id="p.controlId"
        :model-value="value === true"
        :labelledby="p.labelledby"
        :describedby="p.describedby"
        :disabled="p.disabled"
        @update:model-value="set"
      />
      <RadioGroup
        v-else-if="segments && !segmentsFit"
        class="w-full"
        :model-value="String(value ?? '')"
        :label="name"
        :aria-describedby="p.describedby"
        :disabled="p.disabled"
        @update:model-value="set"
      >
        <RadioGroupItem v-for="o in options" :key="o.id" :value="o.id" :disabled="!!o.why">{{
          o.text
        }}</RadioGroupItem>
      </RadioGroup>
      <Segmented
        v-else-if="segments"
        :model-value="String(value ?? '')"
        :label="name"
        :aria-describedby="p.describedby"
        @update:model-value="v => typeof v === 'string' && v && set(v)"
      >
        <SegmentedItem
          v-for="o in options"
          :key="o.id"
          :value="o.id"
          :disabled="p.disabled || !!o.why"
          >{{ o.text }}</SegmentedItem
        >
      </Segmented>
      <Select
        v-else-if="sheet"
        :id="p.controlId"
        :model-value="String(value ?? '')"
        :options="selectOptions"
        :form="SelectForm.Row"
        sheet
        :title="name"
        :note="sheetNote"
        :labelledby="p.labelledby"
        :aria-describedby="p.describedby"
        :disabled="p.disabled"
        @update:model-value="set"
      />
      <Select
        v-else-if="kind.type === 'choice' && kind.style === 'list'"
        :model-value="String(value ?? '')"
        :options="selectOptions"
        :labelledby="p.labelledby"
        :aria-describedby="p.describedby"
        :disabled="p.disabled"
        @update:model-value="set"
      />
      <Slider
        v-else-if="kind.type === 'slider' && stops"
        :model-value="stopAt"
        :min="0"
        :max="stops.length - 1"
        :step="1"
        :value-text="t(`settingsUi.unit.${kind.unit}`, { v: stops[stopAt] ?? 0 })"
        :labelledby="p.labelledby"
        :disabled="p.disabled"
        @update:model-value="(i: number) => (stopDraft = i)"
        @commit="setStop"
      />
      <Slider
        v-else-if="kind.type === 'slider'"
        :model-value="Number(value ?? kind.min)"
        :min="kind.min"
        :max="kind.max"
        :step="kind.step"
        :value-text="t(`settingsUi.unit.${kind.unit}`, { v: Number(value ?? 0) })"
        :labelledby="p.labelledby"
        :disabled="p.disabled"
        @commit="set"
      />
      <Slider
        v-else-if="marks"
        :model-value="markAt"
        :min="0"
        :max="Math.max(0, options.length - 1)"
        :step="1"
        marks
        :value-text="markText"
        :labelledby="p.labelledby"
        :disabled="p.disabled"
        @update:model-value="(i: number) => (markDraft = i)"
        @commit="setMark"
      />
      <DateTimeField
        v-else-if="kind.type === 'dateTime'"
        :model-value="dateDraft ?? String(value ?? '')"
        :min-year="kind.minYear"
        :max-year="kind.maxYear"
        :locale="locale"
        :labelledby="p.labelledby"
        :describedby="p.describedby"
        :disabled="p.disabled"
        @update:model-value="v => (dateDraft = v)"
        @commit="commitDate"
      />
      <Input
        v-else-if="kind.type === 'text'"
        :model-value="String(value ?? '')"
        :aria-labelledby="p.labelledby"
        :aria-describedby="p.describedby"
        :placeholder="key === 'online.wfc' ? t('settings.online.wfc.value.none') : ''"
        :disabled="p.disabled"
        @change="(e: Event) => set((e.target as HTMLInputElement).value)"
      />
      <Swatches
        v-else-if="kind.type === 'colour'"
        :model-value="swatchValue"
        :options="swatchOptions"
        :labelledby="p.labelledby"
        :describedby="p.describedby"
        :disabled="p.disabled"
        @update:model-value="setSwatch"
      />
      <!-- a screen layout: the C09 screens editor (the page asks for the console when its scope has
         none with two screens); the touch controls: the C06 editor, one console at a time -->
      <Button
        v-else-if="kind.type === 'screenLayout' || kind.type === 'touchLayout'"
        :size="ButtonSize.Small"
        :icon="actionIcon"
        :disabled="p.disabled || compact"
        @click="emit('edit')"
        >{{ buttonText }}</Button
      >
      <SettingFileAction
        v-else-if="kind.type === 'file' || kind.type === 'action'"
        :text="badgeOnly ? '' : buttonText"
        :icon="actionIcon"
        :file-state="fileState"
        :in-button="KEEP_FILES.has(key) ? (fileState === noFile ? '' : fileState) : undefined"
        :not-yet="state.notYet"
        :disabled="disabled"
        :loading="choosing"
        :describedby="[p.labelledby, p.describedby].filter(Boolean).join(' ')"
        @choose="choose"
      />
      <template v-else-if="kind.type === 'multi'">
        <SettingOrder
          :model-value="chosenList(value)"
          :options="orderOptions"
          :title="name"
          :labelledby="p.labelledby"
          :disabled="p.disabled"
          @update:model-value="set"
          @dialog="ordering = $event"
        />
        <TvDialogHints v-if="ordering" />
      </template>
      <SettingCards
        v-else-if="(kind.type === 'choice' && kind.style === 'cards') || kind.type === 'apply'"
        :setting-key="key"
        :options="options"
        :apply="kind.type === 'apply'"
        :value="String(value ?? '')"
        :image-url="thumb"
        :labelledby="p.labelledby"
        :describedby="p.describedby"
        :disabled="p.disabled || effectsOff"
        :why="effectsOff ? t('settingsUi.needsNativeCard') : undefined"
        @set="set"
        @apply="askPreset"
      />
    </template>
  </SettingRow>
  <PresetConfirmDialog
    v-if="pendingPreset"
    :preset="pendingPreset"
    escape-closes
    @close="pendingPreset = null"
    @applied="pendingPreset = null"
  />
</template>
