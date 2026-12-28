<script setup lang="ts">
// C02 «Rimappa» (Screens r09-c02-rimappa-i-pulsanti-d / -p / -t): the level being edited
// (ScopeBar: «Tutti i giochi», a console with its Select, «Solo questo gioco»), «Pulsanti A e B»
// (`pad.ab`, controllers only), then «Rimappatura dei pulsanti»: one BindingRow per game button,
// the device's key that gives it. A row (click, A or Enter) starts the capture: 5 s to press the
// key; B (or Esc) held 1 s cancels. A key already used by another row asks under the row: «Sposta
// qui», «Scambia i tasti», «Annulla». Beside it (under it on the phone; not in TV) the TesterCard:
// every key held lights up, the last press says what it does; then «Altre azioni».
//
// Values: `pad.remap` (overrides per controller type, `crates/emudome-core/src/bindings.rs`),
// resolved with the defaults by `emu.controls.bindings`; the level and its table are
// controls/useRemapLevel.ts's, the capture's conflicts controls/useBindingConflict.ts's.
import { computed, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  type Button as GameButton,
  type PadFamily,
  type PadState,
  type Pos,
  type SettingRow,
} from '@/emu'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { useErrorSink } from '@/composables/useToasts'
import type { GameFocus } from '@/lib/gameDetails'
import { AB_LAYOUTS, abLayout, buttonName, isFace, posName, useCapture } from '@/lib/controls'
import type { CaptureDevice } from '@/lib/controls'
import {
  BindingGroup,
  BindingHead,
  BindingHeadKind,
  BindingRow,
} from '@/design-system/components/binding-row'
import { Kbd } from '@/design-system/components/kbd'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import { ScopeBarLevels as ScopeBar, type ScopeLevel } from '@/design-system/components/scope-bar'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { SettingRow as SettingRowView } from '@/design-system/components/setting-row'
import { TesterCard } from '@/design-system/components/tester-card'
import { RemapLevel, levelName } from './levels'
import RemapActions from './RemapActions.vue'
import { sourceUses, isUsedTwice } from './remapTable'
import { buttonsUsing } from './tester'
import { keyboardTesterKeys, sourceKey, testerKeys } from './testerKeys'
import { useBindingConflict } from './useBindingConflict'
import { useButtonTester } from './useButtonTester'
import { useGlobalSettings } from './useGlobalSettings'
import { useRemapLevel } from './useRemapLevel'

const props = defineProps<{
  family: PadFamily
  device: CaptureDevice
  states: PadState[]
  globalRows: Record<string, SettingRow>
  /** Opened from a game's details (L07): its «Solo questo gioco», chosen on arrival. */
  game?: GameFocus | null
}>()
const { t } = useI18n()
const failWith = useErrorSink()
const { touchDensity } = useDeviceLayout()
/** The desktop puts the tester and «Altre azioni» in a column of their own (r09-c02-d). */
const aside = computed(() => !touchDensity.value && !uiMode.tv)
/** No tester in TV (r09-c02-t). */
const withTester = computed(() => !uiMode.tv)
const keyboard = computed(() => props.family === 'keyboard')

// ---- The table at the level being edited ----
const remap = useRemapLevel({
  family: () => props.family,
  game: () => props.game,
  onError: failWith,
})
const { level, contextConsole, consoles, levels, rows, change } = remap
const uses = computed(() => sourceUses(rows.value))
const keyOf = (source: string) => sourceKey(props.family, source)

/** The ScopeBar's levels from useRemapLevel's: their names, short names and lines. */
const scopeLevels = computed<ScopeLevel[]>(() =>
  levels.value.map(l => {
    if (l === RemapLevel.Console)
      return {
        value: l,
        name: levelName(l, contextConsole.value),
        hint: contextConsole.value
          ? t('controls.scope.consoleHint', { console: t(`console.${contextConsole.value}`) })
          : undefined,
        consoles: consoles.value.map(c => ({
          value: c,
          label: t(`console.${c}`),
          short: t(`consoleShort.${c}`),
        })),
      }
    if (l === RemapLevel.Game)
      return {
        value: l,
        name: levelName(l, null),
        short: t('controls.scope.gameShort'),
        hint: props.game?.title,
      }
    return {
      value: l,
      name: levelName(l, null),
      short: t('controls.scope.globalShort'),
      hint: t('controls.scope.globalHint'),
    }
  }),
)
const levelValue = computed({
  get: () => level.value,
  set: v => (level.value = v as RemapLevel),
})
const consoleValue = computed({
  get: () => contextConsole.value ?? '',
  set: c => remap.pickConsole(c),
})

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

// ---- A/B layout (`pad.ab`, «Tutti i giochi») ----
const settings = useGlobalSettings(failWith)
const ab = computed({
  get: () => abLayout(props.globalRows['pad.ab']?.value),
  set: id => void settings.set('pad.ab', id),
})

/** The key held to cancel a capture: the menu's back button on a controller, else Esc. */
const backName = computed(() =>
  props.device.kind === 'pad' ? posName(props.family, props.device.back, false) : 'Esc',
)
/** While listening: what to press, and how to cancel (B or Esc held). */
const prompt = computed(() => {
  const target = capture.target.value
  if (!target) return undefined
  return t(props.device.kind === 'pad' ? 'controls.captureHintPad' : 'controls.captureHintKey', {
    button: buttonName(target as GameButton),
    back: backName.value,
  })
})
</script>

<template>
  <!-- The tester's column beside the table on the desktop only (`aside`). -->
  <div class="flex items-start gap-(--d-tester-gap)">
    <div class="flex min-w-0 flex-1 flex-col gap-4">
      <ScopeBar v-model="levelValue" v-model:console="consoleValue" :levels="scopeLevels" />
      <List v-if="!keyboard">
        <SettingRowView :title="t('firstRun.controller.layouts')">
          <Segmented v-model="ab" :label="t('firstRun.controller.layouts')">
            <SegmentedItem v-for="id in AB_LAYOUTS" :key="id" :value="id">
              {{ t(`firstRun.controller.option.${id}`) }}
            </SegmentedItem>
          </Segmented>
        </SettingRowView>
      </List>

      <LabelledBlock :title="t('controls.remapTitle')">
        <BindingGroup :label="t('controls.gameKeys')">
          <BindingHead :kind="keyboard ? BindingHeadKind.GameKeyboard : BindingHeadKind.Game" />
          <BindingRow
            v-for="r in rows"
            :key="r.button"
            :title="buttonName(r.button)"
            :where="whereOf(r.source)"
            :listening="capture.target.value === r.button"
            :countdown="capture.left.value"
            :controller="!keyboard"
            :cancel-key="backName"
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
      </LabelledBlock>

      <template v-if="!aside">
        <TesterCard
          v-if="withTester"
          :keys="testerKeyList"
          :held="[...tester.held.value]"
          :last="tester.last.value"
          :prompt="prompt"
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
      />
      <RemapActions small @restore="restoreDefaults" />
    </div>
  </div>
</template>
