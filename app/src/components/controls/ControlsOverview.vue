<script setup lang="ts">
// C01 «Controlli» (board «C01 · Desktop · Controlli», Controlli2, 18/11): what you use most
// first. The devices as cards (connected, battery; «In uso» on the controller the section starts
// on), selectable: «Scorciatoie da ricordare» and «Prova i pulsanti» follow the chosen one. The
// controller's shortcuts come from the bindings in force (`DEFAULT_COMBOS` with `pad.combos`),
// the keyboard's from its one table (keyboard.ts): never a list here. The tester is the
// 12-button grid of C02. Then the rows down to C02 «Rimappa i pulsanti», C04 «Stick, grilletti e
// vibrazione» and the touch controls: on the phone a row down to the C06 editor (Settings ›
// Controlli touch with the editor open, its console chosen first; #112), elsewhere a plain row
// that says they are customised on the phone (no chevron: it leads nowhere).
//
// TODO(design, C01): the board also lists controllers used before and now disconnected
// («Non collegato · ricordato»); EmuDome does not remember controllers yet.
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Gamepad2, Keyboard } from '@lucide/vue'
import {
  emu,
  type ComboRow,
  type PadFamily,
  type PadInfo,
  type PadState,
  type Pos,
  type RemapRow,
  type SettingRow,
} from '@/emu'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useKeyboardKeys } from '@/composables/useKeyboardKeys'
import { uiMode } from '@/composables/useUiMode'
import { useErrorSink } from '@/composables/useToasts'
import { useShellJump } from '@/components/shell/useShellJump'
import { gamepadName } from '@/i18n/labels'
import { buttonName, keyName, posName, testerCells } from '@/lib/controls'
import { GLOBAL } from '@/lib/settingsModel'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import DeviceCard from './DeviceCard.vue'
import TesterCard from './TesterCard.vue'
import ShortcutsToRemember from './ShortcutsToRemember.vue'
import ShortcutsTable from './ShortcutsTable.vue'
import { connectionText, familyOf, isSameDevice, type Device, type DeviceId } from './devices'
import { keyboardRememberLines, padRememberLines, shortcutTableRows } from './shortcutLines'
import { ControlsTab } from './tabs'
import { buttonsUsing } from './tester'
import { useButtonTester } from './useButtonTester'
import { Heading, HeadingVariant } from '@/design-system-legacy/components/heading'
import { LinkRow } from '@/design-system-legacy/components/link-row'
import { SectionPage, SectionWidth } from '@/design-system-legacy/components/section-page'

const props = defineProps<{
  pads: PadInfo[]
  /** The device chosen in this section. */
  device: Device
  states: PadState[]
  globalRows: Record<string, SettingRow>
  /** The touch controls can be edited on this device (Settings' `touch.tedit` row is open). */
  touchEditable: boolean
}>()
const emit = defineEmits<{
  pick: [DeviceId]
  /** Go one step down: C02 remap, C03 shortcuts, C04 sticks. */
  open: [ControlsTab]
}>()
const { t } = useI18n()
const failWith = useErrorSink()
const jump = useShellJump()

const family = computed(() => familyOf(props.device))
const isKeyboard = computed(() => props.device === 'keyboard')
/** The keyboard's card: on the phone only once a physical keyboard was used (#118). */
const keyboardKeys = useKeyboardKeys()
/** The computer shows every shortcut in one table; the phone and the TV keep the device's list. */
const { touchDensity } = useDeviceLayout()
const fullTable = computed(() => !touchDensity.value && !uiMode.tv)
/** The keyboard has no controller shortcuts: the table's controller column is a generic pad's. */
const padFamily = computed<PadFamily>(() =>
  family.value === 'keyboard' ? 'generic' : family.value,
)

// ---- Bindings in force at «Tutti i giochi»: the shortcuts and what a press does in the game ----
const combos = ref<ComboRow[]>([])
const modifier = ref<Pos>('l3')
const remap = ref<RemapRow[]>([])
async function load() {
  try {
    const own = await emu.controls.bindings(family.value, GLOBAL)
    remap.value = own.remap
    const pad =
      padFamily.value === family.value ? own : await emu.controls.bindings(padFamily.value, GLOBAL)
    combos.value = pad.combos
    modifier.value = pad.modifier
  } catch (e) {
    failWith(e)
  }
}
watch(family, () => void load())
// A key of their contents: a row replaced with an equal value asks nothing, a real change of the
// combos or the remap (replaced or changed in place) asks for the bindings again.
watch(
  () =>
    JSON.stringify([props.globalRows['pad.combos']?.value, props.globalRows['pad.remap']?.value]),
  () => void load(),
)
onMounted(() => void load())

const lines = computed(() =>
  isKeyboard.value
    ? keyboardRememberLines()
    : padRememberLines(family.value, modifier.value, combos.value),
)
const tableRows = computed(() =>
  shortcutTableRows(
    keyboardRememberLines(),
    padRememberLines(padFamily.value, modifier.value, combos.value),
  ),
)
const tableHint = computed(() =>
  t('controls.overview.shortcutsHint', {
    modifier: posName(padFamily.value, modifier.value, false),
  }),
)
const shortcutsHint = computed(() =>
  isKeyboard.value
    ? t('controls.overview.keyboardKeys')
    : t('controls.overview.shortcutsHint', {
        modifier: posName(family.value, modifier.value, false),
      }),
)

// ---- Tester: what is held lights up; the last press says what it does in the game ----
const cells = computed(() => testerCells(family.value, remap.value))
function sourceText(source: string): string {
  return family.value === 'keyboard' ? keyName(source) : posName(family.value, source as Pos)
}
function describe(source: string): string {
  const users = buttonsUsing(remap.value, source).map(buttonName)
  return users.length
    ? t('controls.overview.lastPressed', { source: sourceText(source), button: users.join(', ') })
    : t('controls.overview.lastUnused', { source: sourceText(source) })
}
const tester = useButtonTester({
  padId: () => (props.device === 'keyboard' ? null : props.device.id),
  describe,
})
watch(() => props.states, tester.onPads)
watch(() => props.device, tester.reset)

// ---- Rows down to C02 / C04 ----
const sticksSub = computed(() =>
  t('controls.overview.sticksSub', {
    dead: Number(props.globalRows['pad.dead']?.value ?? 15),
    trig: Number(props.globalRows['pad.trig']?.value ?? 50),
  }),
)
</script>

<template>
  <SectionPage :width="SectionWidth.Full">
    <Heading as="h1" :variant="HeadingVariant.Title">{{ t('shell.controls') }}</Heading>

    <div
      class="grid grid-cols-[repeat(auto-fit,minmax(var(--spacing-legacy-tile-min),1fr))] gap-legacy-8"
      role="radiogroup"
      :aria-label="t('controls.devices')"
    >
      <DeviceCard
        v-for="(p, i) in pads"
        :key="p.id"
        :icon="Gamepad2"
        :name="gamepadName(p)"
        :detail="connectionText(p)"
        :chosen="isSameDevice(device, p)"
        :badge="i === 0 ? t('controls.overview.inUse') : undefined"
        :data-nav-initial="i === 0 ? '' : undefined"
        @click="emit('pick', p.id)"
      />
      <DeviceCard
        v-if="keyboardKeys || isKeyboard"
        :icon="Keyboard"
        :name="t('controls.keyboard')"
        :detail="t('controls.keyboardDetail')"
        :chosen="isSameDevice(device, 'keyboard')"
        :data-nav-initial="pads.length === 0 ? '' : undefined"
        @click="emit('pick', 'keyboard')"
      />
    </div>

    <div
      class="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-start gap-legacy-12 max-controls-stack:grid-cols-[minmax(0,1fr)]"
    >
      <ShortcutsTable
        v-if="fullTable"
        :rows="tableRows"
        :hint="tableHint"
        @edit="emit('open', ControlsTab.Shortcuts)"
      />
      <ShortcutsToRemember
        v-else
        :lines="lines"
        :hint="shortcutsHint"
        @edit="emit('open', ControlsTab.Shortcuts)"
      />

      <section class="flex flex-col gap-legacy-8">
        <TesterCard
          :cells="cells"
          :held="tester.held.value"
          :last="tester.last.value"
          :idle="t('controls.overview.press')"
        />

        <Card :variant="CardVariant.List">
          <LinkRow
            :name="t('controls.overview.remap')"
            :sub="t('controls.overview.remapSub')"
            @click="emit('open', ControlsTab.Remap)"
          />
          <LinkRow
            :name="t('controls.overview.sticks')"
            :sub="sticksSub"
            :disabled="isKeyboard"
            @click="emit('open', ControlsTab.Sticks)"
          />
          <LinkRow
            v-if="touchEditable && jump"
            :name="t('controls.overview.touch')"
            :sub="t('controls.overview.touchEdit')"
            @click="jump('touchEditor')"
          />
        </Card>
        <!-- Not a row: nothing here leads anywhere, the touch layout is edited on the phone. -->
        <p
          v-if="!(touchEditable && jump)"
          class="m-legacy-0 px-legacy-12 text-legacy-caption text-legacy-ink-muted"
        >
          {{ t('controls.overview.touch') }} · {{ t('controls.overview.touchSub') }}
        </p>
      </section>
    </div>
  </SectionPage>
</template>
