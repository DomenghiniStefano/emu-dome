<script setup lang="ts">
// C02 «Rimappa i pulsanti» (package a09-007, a09-008 listening, a09-004 tester held phone,
// a09-009 desktop, a09-016 TV): «Valgono per» (the package's ScopeBar: «Tutti i giochi», a
// console with its picker, «Un gioco» with its picker, the library's games) with «Mostra solo le
// modificate», «Pulsanti A e B» (`pad.ab`, controllers only), then «Rimappatura dei pulsanti»: one
// BindingRow per game button, the device's key that gives it. A row (click, A or Enter) starts the
// capture: 5 s to press the key; Home cancels on a controller, B (or Esc) held 1 s too. A key
// already used by another row asks under the row: «Sposta qui», «Scambia i tasti», «Annulla». Then
// «Prova i pulsanti» (it lives only here: every key held lights up, the last press says what it
// does; not in TV; with a controller, while its card has the focus every button is the test's,
// useTestRun) and «Altre azioni». The desktop puts the tester and «Altre azioni» in a column of
// their own.
// L2 / R2 (TV) step the bar's voice. A row reset while only the changed ones are shown leaves the
// list: the focus goes to the row that took its place, else the one before, else the filter.
//
// Values: `pad.remap` (overrides per controller type, `crates/emudome-core/src/bindings.rs`),
// resolved with the defaults by `emu.controls.bindings`; the voice and its table are
// controls/useRemapLevel.ts's, the capture's conflicts controls/useBindingConflict.ts's.
import { computed, inject, nextTick, onBeforeUnmount, ref, watch, watchEffect } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  type Button as GameButton,
  type LibraryGame,
  type PadFamily,
  type PadState,
  type Pos,
  type SettingRow,
} from '@/emu'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { useErrorSink } from '@/composables/useToasts'
import type { GameFocus } from '@/lib/gameDetails'
import { AB_LAYOUTS, abLayout, buttonName, isFace, useCapture } from '@/lib/controls'
import type { CaptureDevice } from '@/lib/controls'
import { library } from '@/lib/library'
import { focusInitial, useNavSection } from '@/nav'
import {
  BindingGroup,
  BindingHead,
  BindingHeadKind,
  BindingRow,
} from '@/design-system/components/binding-row'
import { FieldNote } from '@/design-system/components/field'
import { Kbd } from '@/design-system/components/kbd'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import ScopeGamePicker from '@/components/settings/ScopeGamePicker.vue'
import { ScopeBar, ScopeKind } from '@/design-system/components/scope-bar'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { SettingRow as SettingRowView } from '@/design-system/components/setting-row'
import { TesterCard } from '@/design-system/components/tester-card'
import RemapActions from './RemapActions.vue'
import { LIT_ROW } from '@/components/settings/litRow'
import { isUsedTwice, shownRows, sourceUses } from './remapTable'
import { AB_ROW, REMAP_ROW } from './rows'
import { buttonsUsing } from './tester'
import { keyboardTesterKeys, sourceKey, testerKeys } from './testerKeys'
import { useBindingConflict } from './useBindingConflict'
import { useButtonTester } from './useButtonTester'
import { useGlobalSettings } from './useGlobalSettings'
import { useRemapLevel } from './useRemapLevel'
import { useTestRun } from './useTestRun'
import { remapSteps } from './remapSteps'
import { useRowRefocus } from './useRowRefocus'

const props = defineProps<{
  family: PadFamily
  device: CaptureDevice
  states: PadState[]
  globalRows: Record<string, SettingRow>
  /** Opened from a game's details (L07): its «Un gioco», chosen on arrival. */
  game?: GameFocus | null
}>()
const { t } = useI18n()
const failWith = useErrorSink()
const { touchDensity } = useDeviceLayout()
/** The desktop puts the tester and «Altre azioni» in a column of their own (a09-009). */
const aside = computed(() => !touchDensity.value && !uiMode.tv)
/** No tester in TV (a09-016). */
const withTester = computed(() => !uiMode.tv)
const keyboard = computed(() => props.family === 'keyboard')

// ---- The table at the voice being edited ----
const remap = useRemapLevel({
  family: () => props.family,
  game: () => props.game,
  onError: failWith,
})
const { level, contextConsole, consoles, kinds, gameTitle, rows, change } = remap
const uses = computed(() => sourceUses(rows.value))
const keyOf = (source: string) => sourceKey(props.family, source)

const levelValue = computed({
  get: () => level.value,
  set: (k: ScopeKind) => remap.setLevel(k),
})
const consoleValue = computed({
  get: () => contextConsole.value ?? consoles.value[0] ?? '',
  set: c => remap.pickConsole(c),
})
const consoleOptions = computed(() =>
  consoles.value.map(c => ({
    value: c,
    label: t(`console.${c}`),
    short: t(`consoleShort.${c}`),
  })),
)
/** «Un gioco»'s picker: the library's games shown, by name. */
const pickable = computed(() =>
  library.games.filter(g => !g.hidden).sort((a, b) => a.title.localeCompare(b.title)),
)
function chooseGame(g: LibraryGame, close: () => void) {
  remap.pickGame(g)
  close()
}

// ---- «Mostra solo le modificate» ----
const changedOnly = ref(false)
const shown = computed(() => shownRows(rows.value, changedOnly.value))

// ---- Capture and conflicts ----
const capture = useCapture({
  device: () => props.device,
  state: id => props.states.find(s => s.id === id),
  done: (id, source) => void assign(id as GameButton, source),
})
const { conflict, assign, move, swap } = useBindingConflict({
  rows: () => rows.value.map(r => ({ id: r.button, source: r.source })),
  write: change,
  assigned: (button, source) =>
    (tester.last.value = { button: keyOf(source).label, action: buttonName(button) }),
})

// ---- Tester: what is held lights up; the last press says what it does in the game ----
const tester = useButtonTester({
  padId: () => (props.device.kind === 'pad' ? props.device.id : null),
  describe: source => ({
    button: keyOf(source).label,
    action: buttonsUsing(rows.value, source).map(buttonName).join(', ') || undefined,
  }),
  paused: () => capture.target.value !== null,
})
/** The tester's keys: the 16 of a controller, or the keys in use on the keyboard. */
const testerKeyList = computed(() =>
  keyboard.value ? keyboardTesterKeys(rows.value.map(r => r.source)) : testerKeys(props.family),
)
// With a controller, the test runs while its card has the focus: Home, or B held, ends it.
const run = useTestRun({
  pad: () => props.device.kind === 'pad',
  back: () => (props.device.kind === 'pad' ? props.device.back : 'south'),
})
watch(
  () => tester.held.value,
  held => run.onHeld(held),
)
/** «Home», as the exit line and a listening row name it. */
const homeKey = computed(() => t('flow.hintHome'))
// The capture first: a press that ends it is then described by the tester.
watch(
  () => props.states,
  s => {
    capture.onPads(s)
    tester.onPads(s)
  },
)

function startCapture(button: GameButton) {
  conflict.value = null
  if (capture.target.value === button) return capture.stop()
  capture.start(button)
}

// Under «Mostra solo le modificate» a row leaves the list while it has the focus (a reset, a
// capture giving its default key back, another level): the focus goes to its neighbour, or to the
// switch when none is left.
const root = ref<HTMLElement | null>(null)
const table = ref<HTMLElement | null>(null)
useRowRefocus(
  shown,
  r => r.button,
  table,
  () => root.value?.querySelector<HTMLElement>('[role="switch"]'),
)

/** A row's «Ripristina»: its default key, asking like a capture when another row has it. */
function resetRow(button: GameButton, to: string | null) {
  conflict.value = null
  if (to) void assign(button, to)
  else void change({ [button]: null })
}

/** The other row that has this row's key: «L lo usa anche Select.» */
function warningOf(button: GameButton, source: string | null): string | undefined {
  // A row listening says nothing else: its field does.
  if (capture.target.value === button) return undefined
  const row = rows.value.find(r => r.button === button)
  if (!row || !source || !isUsedTwice(row, uses.value)) return undefined
  const other = rows.value.find(r => r.button !== button && r.source === source)
  return other
    ? t('controls.usedAlso', { key: keyOf(source).label, button: buttonName(other.button) })
    : undefined
}
const resolveText = computed(() =>
  conflict.value
    ? t('controls.usedAlready', {
        key: keyOf(conflict.value.source).label,
        button: buttonName(conflict.value.other),
      })
    : undefined,
)
/** A face button's side, after its name («a destra»): a name alone does not say where it is. */
const whereOf = (source: string | null) =>
  !keyboard.value && source && isFace(source as Pos)
    ? t(`controls.where.${source as 'south' | 'east' | 'west' | 'north'}`)
    : undefined

async function restoreDefaults() {
  conflict.value = null
  await remap.restoreDefaults()
}

/** The row a search result opened (Settings): «Pulsanti A e B» takes its ring. */
const lit = inject(LIT_ROW, null)

// ---- A/B layout (`pad.ab`, «Tutti i giochi») ----
const settings = useGlobalSettings(failWith)
const ab = computed({
  get: () => abLayout(props.globalRows['pad.ab']?.value),
  set: id => void settings.set('pad.ab', id),
})

/** While listening: what to press; on the keyboard, how to cancel too (a controller's row says
 * «Home per annullare»). */
const prompt = computed(() => {
  const target = capture.target.value
  if (!target) return undefined
  const button = buttonName(target as GameButton)
  return props.device.kind === 'pad'
    ? t('controls.captureHintPad', { button })
    : t('controls.captureHintKey', { button, back: 'Esc' })
})

// The first focus is row A (a09-016): the rows arrive after the page opened, which found no
// control there and left the focus nowhere; taken only if the user has not moved it meanwhile.
// Not on the phone: there the row is below the fold and the page would open scrolled.
const stopFirst = watch(rows, async list => {
  if (list.length === 0) return
  stopFirst()
  if (touchDensity.value) return
  await nextTick()
  if (table.value) focusInitial(table.value, { unlessMoved: true })
})

// ---- L2 / R2 (TV): the bar's voice before or after ----
const bar = ref<{ step: (dir: -1 | 1) => boolean } | null>(null)
useNavSection(root, { level: dir => bar.value?.step(dir) ?? false })
// The TV keys' bar names L2 / R2 while there is a voice to step to.
watchEffect(() => (remapSteps.value = kinds.value.length > 1))
onBeforeUnmount(() => (remapSteps.value = false))
</script>

<template>
  <!-- The tester's column beside the table on the desktop only (`aside`). -->
  <div ref="root" class="flex items-start gap-(--d-tester-gap)">
    <div class="flex min-w-0 flex-1 flex-col gap-4">
      <ScopeBar
        ref="bar"
        v-model="levelValue"
        v-model:console="consoleValue"
        v-model:changed-only="changedOnly"
        :kinds="kinds"
        :consoles="consoleOptions"
        :game="gameTitle"
        filter
      >
        <template #game="{ close }">
          <ScopeGamePicker :games="pickable" @pick="chooseGame($event, close)" />
        </template>
      </ScopeBar>
      <List v-if="!keyboard">
        <SettingRowView
          :data-setting-key="AB_ROW"
          :title="t('firstRun.controller.layouts')"
          :highlighted="lit === AB_ROW"
        >
          <Segmented v-model="ab" :label="t('firstRun.controller.layouts')">
            <SegmentedItem v-for="id in AB_LAYOUTS" :key="id" :value="id">
              {{ t(`firstRun.controller.option.${id}`) }}
            </SegmentedItem>
          </Segmented>
        </SettingRowView>
      </List>

      <LabelledBlock :title="t('controls.remapTitle')">
        <FieldNote v-if="shown.length === 0 && rows.length > 0">{{
          t('controls.noneChanged')
        }}</FieldNote>
        <!-- data-controls-first: the page's first focus is row A once the rows are there (a09-016). -->
        <div
          v-else
          ref="table"
          :data-controls-first="touchDensity ? undefined : ''"
          :data-setting-key="rows.length ? REMAP_ROW : undefined"
        >
          <BindingGroup :label="t('controls.gameKeys')">
            <BindingHead :kind="keyboard ? BindingHeadKind.GameKeyboard : BindingHeadKind.Game" />
            <BindingRow
              v-for="(r, i) in shown"
              :key="r.button"
              :initial="i === 0 && !touchDensity"
              :title="buttonName(r.button)"
              :where="whereOf(r.source)"
              :listening="capture.target.value === r.button"
              :countdown="capture.left.value"
              :controller="!keyboard"
              :cancel-key="homeKey"
              :modified="r.changed"
              :warning="warningOf(r.button, r.source)"
              :resolve="conflict && conflict.id === r.button ? resolveText : undefined"
              @capture="startCapture(r.button)"
              @reset="resetRow(r.button, r.default)"
              @move="move"
              @swap="swap"
              @cancel="conflict = null"
            >
              <Kbd
                v-if="r.source"
                :shape="keyOf(r.source).shape"
                :icon="keyOf(r.source).icon"
                :label="keyOf(r.source).label"
                >{{ keyOf(r.source).label }}</Kbd
              >
              <span v-else>{{ t('controls.none') }}</span>
            </BindingRow>
          </BindingGroup>
        </div>
      </LabelledBlock>

      <template v-if="!aside">
        <TesterCard
          v-if="withTester"
          :keys="testerKeyList"
          :held="[...tester.held.value]"
          :last="tester.last.value"
          :prompt="prompt"
          :exit-key="keyboard ? undefined : homeKey"
          @enter="run.start"
          @leave="run.stop"
        />
        <RemapActions :small="false" @restore="restoreDefaults" />
      </template>
    </div>

    <div v-if="aside" class="mt-7 flex flex-none flex-col gap-(--d-block-gap)">
      <TesterCard
        :keys="testerKeyList"
        :held="[...tester.held.value]"
        :last="tester.last.value"
        :prompt="prompt"
        :exit-key="keyboard ? undefined : homeKey"
        @enter="run.start"
        @leave="run.stop"
      />
      <RemapActions small @restore="restoreDefaults" />
    </div>
  </div>
</template>
