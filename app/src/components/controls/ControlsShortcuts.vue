<script setup lang="ts">
// C03 «Scorciatoie» (Screens r09-c03-scorciatoie-d / -p): «Scorciatoie del controller» with its
// note, the shortcut button (`pad.mod`, a settings row) and the shortcuts held with it
// (`pad.combos`, «Tutti i giochi») as BindingRows: the key is captured like a remap row (the
// shortcut button itself is refused), a key another shortcut uses asks under the row «Sposta qui»,
// «Scambia i tasti», «Annulla». The rows come from `DEFAULT_COMBOS` (Rust): a reserved one, whose
// feature does not exist yet, is «Prossimamente» and cannot change; a two-screen one says «Solo DS
// e 3DS». «A schermo intero» is the keyboard's F11 only (not in TV). On the phone the key goes
// under the name (`under`). On the keyboard the shortcuts are the fixed keys of keyboard.ts, read
// only, after the key table's and the input display's switches.
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  emu,
  type ComboRow,
  type HotkeyId,
  type PadFamily,
  type PadState,
  type Pos,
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
import {
  BindingGroup,
  BindingHead,
  BindingHeadKind,
  BindingRow,
} from '@/design-system/components/binding-row'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List } from '@/design-system/components/list'
import { SettingLayout, SettingRow as NewSettingRow } from '@/design-system/components/setting-row'
import SettingRowView from '@/components/settings/SettingRow.vue'
import ShortcutKeys from './ShortcutKeys.vue'
import { codeKey, posKey } from './testerKeys'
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

const modEntry = computed(() => props.schema.entries.find(e => e.key === 'pad.mod'))
/** `pad.lid`, shown only where the catalogue shows it (two-screen consoles, its phase). */
const lidEntry = computed(() => {
  const e = props.schema.entries.find(e => e.key === 'pad.lid')
  return e && isShown(e, props.schema) ? e : undefined
})
/** «Mostra i tasti all'avvio del gioco»: the key table's switch, on the keyboard's tab. */
const keyTableEntry = computed(() => props.schema.entries.find(e => e.key === 'pad.keytable'))
/** «Mostra i tasti a schermo all'avvio del gioco» (#242): the input display's, beside it. */
const inputDisplayEntry = computed(() => props.schema.entries.find(e => e.key === 'pad.inputdisp'))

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
  <LabelledBlock
    v-if="family !== 'keyboard'"
    :title="t('controls.padShortcuts')"
    :note="t('controls.modNote')"
  >
    <List v-if="modEntry">
      <SettingRowView
        :entry="modEntry"
        :row="globalRows['pad.mod']"
        :schema="schema"
        level="global"
        :level-name="() => t('settingsUi.scope.global')"
        :scoped="false"
        @set="v => settings.set('pad.mod', v)"
        @reset="settings.reset('pad.mod')"
      />
      <!-- Ridisegno 25f: «Chiudi e apri il coperchio» (DS, 3DS), a row of the Settings page
           «Controller e tastiera» before the redesign, lost when the page became these tabs. -->
      <SettingRowView
        v-if="lidEntry"
        :entry="lidEntry"
        :row="globalRows['pad.lid']"
        :schema="schema"
        level="global"
        :level-name="() => t('settingsUi.scope.global')"
        :scoped="false"
        @set="v => settings.set('pad.lid', v)"
        @reset="settings.reset('pad.lid')"
      />
    </List>
    <div class="mt-3">
      <BindingGroup :label="t('controls.overview.shortcuts')" :under="touchDensity">
        <BindingHead :kind="BindingHeadKind.Shortcuts" />
        <BindingRow
          v-for="r in rows"
          :key="r.hotkey"
          :title="hotkeyName(r.hotkey)"
          :listening="capture.target.value === r.hotkey"
          :countdown="capture.left.value"
          controller
          :cancel-key="device.kind === 'pad' ? posName(padFamily, device.back, false) : undefined"
          :modified="r.pos !== r.default"
          :soon="r.status === 'later'"
          :ds-only="r.status === 'dualScreen'"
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
          v-if="keyboardKeys && !uiMode.tv"
          :title="t('controls.keys.fullscreen')"
          :fixed="fullscreenKey"
        />
      </BindingGroup>
    </div>
  </LabelledBlock>

  <LabelledBlock v-else :title="t('controls.overview.keyboardKeys')">
    <List v-if="keyTableEntry">
      <SettingRowView
        :entry="keyTableEntry"
        :row="globalRows['pad.keytable']"
        :schema="schema"
        level="global"
        :level-name="() => t('settingsUi.scope.global')"
        :scoped="false"
        @set="v => settings.set('pad.keytable', v)"
        @reset="settings.reset('pad.keytable')"
      />
      <SettingRowView
        v-if="inputDisplayEntry"
        :entry="inputDisplayEntry"
        :row="globalRows['pad.inputdisp']"
        :schema="schema"
        level="global"
        :level-name="() => t('settingsUi.scope.global')"
        :scoped="false"
        @set="v => settings.set('pad.inputdisp', v)"
        @reset="settings.reset('pad.inputdisp')"
      />
    </List>
    <List>
      <NewSettingRow
        v-for="k in KEYBOARD_SHORTCUTS"
        :key="k.code"
        :title="hotkeyName(k.action)"
        :layout="SettingLayout.Keep"
        :soon="k.status === 'later'"
        :badge="
          k.status !== 'dualScreen'
            ? undefined
            : dsAlone(k.action)
              ? t('ds.bind.ndsOnly')
              : t('ds.bind.dsOnly')
        "
      >
        <ShortcutKeys :keys="[[codeKey(k.code)]]" />
      </NewSettingRow>
    </List>
  </LabelledBlock>
</template>
