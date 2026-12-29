<script setup lang="ts">
// C03 «Scorciatoie» (package a09-010 phone, a09-012 desktop): the note on the shortcut button, its
// row (`pad.mod`) and «Chiudi e apri il coperchio» (`pad.lid`, two-screen consoles), then every
// shortcut held with it (`pad.combos`, «Tutti i giochi») in groups (shortcutGroups.ts): «Menu e
// salvataggi» (the quick menu's says Home opens it too), «Velocità», «Schermata» (with «A schermo
// intero», the keyboard's F11 only, not in TV), «Solo DS e 3DS». Each a BindingRow: the key is
// captured like a remap row (the shortcut button itself is refused), a key another shortcut uses
// asks under the row «Sposta qui», «Scambia i tasti», «Annulla». The rows come from
// `DEFAULT_COMBOS` (Rust): a reserved one, whose feature does not exist yet, is «Prossimamente» and
// cannot change. On the phone the key goes under the name (`under`). A controller only: the
// keyboard's fixed keys are listed on the hub.
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  emu,
  type ComboRow,
  type HotkeyId,
  type PadFamily,
  type PadState,
  type Pos,
  type SettingEntry,
  type SettingRow,
  type SettingsSchema,
} from '@/emu'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useKeyboardKeys } from '@/composables/useKeyboardKeys'
import { useSettingsChanged } from '@/composables/useSettingsChanged'
import { uiMode } from '@/composables/useUiMode'
import { useErrorSink } from '@/composables/useToasts'
import { combosList, dsAlone, hotkeyName, keyName, posName, useCapture } from '@/lib/controls'
import type { CaptureDevice } from '@/lib/controls'
import { KEYBOARD_SHORTCUTS } from '@/lib/keyboard'
import { GLOBAL, isShown } from '@/lib/settingsModel'
import { BindingGroup, BindingRow } from '@/design-system/components/binding-row'
import { FieldNote } from '@/design-system/components/field'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import SettingRowView from '@/components/settings/SettingRow.vue'
import ShortcutKeys from './ShortcutKeys.vue'
import { COMBOS_ROW, SHORTCUT_ROWS } from './rows'
import { ShortcutGroup, shortcutGroups } from './shortcutGroups'
import { posKey } from './testerKeys'
import { useBindingConflict } from './useBindingConflict'
import { useGlobalSettings } from './useGlobalSettings'

const props = defineProps<{
  family: PadFamily
  device: CaptureDevice
  states: PadState[]
  schema: SettingsSchema
  globalRows: Record<string, SettingRow>
}>()
const { t } = useI18n()
const failWith = useErrorSink()
const settings = useGlobalSettings(failWith)
const { touchDensity } = useDeviceLayout()

/** The keyboard has no controller shortcuts: the names are those of a generic pad. */
const padFamily = computed<PadFamily>(() =>
  props.family === 'keyboard' ? 'generic' : props.family,
)
const rows = ref<ComboRow[]>([])
const modifier = ref<Pos>('l3')
async function load() {
  try {
    const b = await emu.controls.bindings(padFamily.value, GLOBAL)
    rows.value = b.combos
    modifier.value = b.modifier
  } catch (e) {
    failWith(e)
  }
}
const groups = computed(() => shortcutGroups(rows.value))
const GROUP_TITLES = {
  [ShortcutGroup.Menu]: 'controls.group.menu',
  [ShortcutGroup.Speed]: 'controls.group.speed',
  [ShortcutGroup.Screen]: 'controls.group.screen',
  [ShortcutGroup.DualScreen]: 'controls.group.dualScreen',
} as const

/** `pad.mod`, and `pad.lid` where the catalogue shows it (two-screen consoles, its phase). */
const entries = computed(() =>
  SHORTCUT_ROWS.map(k => props.schema.entries.find(e => e.key === k)).filter(
    (e): e is SettingEntry => !!e && isShown(e, props.schema),
  ),
)

// ---- Capture and conflicts ----
const capture = useCapture({
  device: () => props.device,
  state: id => props.states.find(s => s.id === id),
  done: (id, source) => void assign(id as HotkeyId, source as Pos),
})
watch(
  () => props.states,
  s => capture.onPads(s),
)

function change(hotkey: HotkeyId) {
  conflict.value = null
  refused.value = null
  if (capture.target.value === hotkey) return capture.stop()
  capture.start(hotkey)
}

async function write(changes: Partial<Record<HotkeyId, Pos | null>>) {
  const list = combosList(rows.value, changes)
  if (list.length === 0 && props.globalRows['pad.combos']?.source === 'global')
    await settings.reset('pad.combos')
  else await settings.set('pad.combos', list)
}

const binding = useBindingConflict({
  rows: () => rows.value.map(r => ({ id: r.hotkey, source: r.pos })),
  write,
  // The shortcut button itself cannot be a shortcut: the row says so (`refusedText`).
  refuse: pos => pos === modifier.value,
})
const { conflict, refused, move, swap } = binding
const assign = (hotkey: HotkeyId, pos: Pos) => binding.assign(hotkey, pos)
/** A row's «Ripristina»: its default combo, asking like a capture when another row has it. */
function resetRow(r: ComboRow) {
  conflict.value = null
  refused.value = null
  if (r.default) void assign(r.hotkey, r.default)
  else void write({ [r.hotkey]: null })
}
const refusedText = computed(() =>
  t('controls.isModifier', { key: posName(padFamily.value, modifier.value, false) }),
)

/** The keys of a row: the shortcut button and the one pressed with it. */
const comboKeys = (pos: Pos | null) =>
  pos ? [[posKey(padFamily.value, modifier.value), posKey(padFamily.value, pos)]] : []
const resolveText = computed(() =>
  conflict.value
    ? t('controls.usedAlready', {
        key: posName(padFamily.value, conflict.value.source, false),
        button: hotkeyName(conflict.value.other),
      })
    : undefined,
)

/** Fullscreen has no controller shortcut: its key, from the keyboard table. */
const fullscreenKey = keyName(KEYBOARD_SHORTCUTS.find(k => k.action === 'fullscreen')?.code ?? '')
/** That row on the phone only once a physical keyboard was used (#118); never in TV. */
const keyboardKeys = useKeyboardKeys()

onMounted(() => void load())
useSettingsChanged(['pad.combos', 'pad.mod'], () => void load())
</script>

<template>
  <!-- data-controls-first: the page's first focus is its first control (ControlsView). -->
  <div data-controls-first class="flex flex-col gap-(--d-block-gap)">
    <div class="flex flex-col gap-2">
      <FieldNote>{{ t('controls.modNote') }}</FieldNote>
      <List v-if="entries.length > 0">
        <SettingRowView
          v-for="e in entries"
          :key="e.key"
          :entry="e"
          :row="globalRows[e.key]"
          :schema="schema"
          level="global"
          :level-name="() => t('settingsUi.scope.global')"
          :scoped="false"
          @set="v => settings.set(e.key, v)"
          @reset="settings.reset(e.key)"
        />
      </List>
    </div>

    <!-- `pad.combos`: the list a search result for it opens. -->
    <div
      v-if="groups.length"
      :data-setting-key="COMBOS_ROW"
      class="flex flex-col gap-(--d-block-gap)"
    >
      <LabelledBlock v-for="g in groups" :key="g.group" :title="t(GROUP_TITLES[g.group])">
        <BindingGroup :label="t(GROUP_TITLES[g.group])" :under="touchDensity">
          <BindingRow
            v-for="r in g.rows"
            :key="r.hotkey"
            :title="hotkeyName(r.hotkey)"
            :desc="r.hotkey === 'menu' ? t('controls.menuAlso') : undefined"
            :listening="capture.target.value === r.hotkey"
            :countdown="capture.left.value"
            controller
            :cancel-key="device.kind === 'pad' ? posName(padFamily, device.back, false) : undefined"
            :modified="r.pos !== r.default"
            :soon="r.status === 'later'"
            :nds-only="r.status === 'dualScreen' && dsAlone(r.hotkey)"
            :warning="refused === r.hotkey ? refusedText : undefined"
            :resolve="conflict && conflict.id === r.hotkey ? resolveText : undefined"
            @capture="change(r.hotkey)"
            @reset="resetRow(r)"
            @move="move"
            @swap="swap"
            @cancel="conflict = null"
          >
            <ShortcutKeys v-if="r.pos" :keys="comboKeys(r.pos)" />
            <span v-else>{{ t('controls.none') }}</span>
          </BindingRow>
          <BindingRow
            v-if="g.group === ShortcutGroup.Screen && keyboardKeys && !uiMode.tv"
            :title="t('controls.keys.fullscreen')"
            :fixed="fullscreenKey"
          />
        </BindingGroup>
      </LabelledBlock>
    </div>
  </div>
</template>
