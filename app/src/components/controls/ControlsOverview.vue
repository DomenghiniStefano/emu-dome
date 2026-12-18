<script setup lang="ts">
// C01 «Controller e tastiera» (Screens r09-c01-panoramica-del-controller-d / -p / -l / -t, and
// r09-e05-nessun-controller-d with the keyboard alone): the devices as a row of choice cards (the
// chosen one has the check; the rest of the page follows it), the rows down to C02 «Rimappa i
// pulsanti» and C04 «Stick e grilletti» (a controller only), on the phone to the C06 touch controls
// editor (Settings › Controlli touch with the editor open, #112), «Scorciatoie da ricordare» with
// «Modifica le scorciatoie» down to C03, and the TesterCard. The controller's shortcuts come from
// the bindings in force (`DEFAULT_COMBOS` with `pad.combos`), the keyboard's from its one table
// (keyboard.ts): never a list here. The desktop and TV put the tester in a column of its own; the
// phone stacks it between the rows and the shortcuts.
import { computed, onMounted, ref, watch } from 'vue'
import { RadioGroupItem } from 'reka-ui'
import { useI18n } from '@/i18n/typed'
import { Gamepad2, Keyboard, Pencil } from '@lucide/vue'
import {
  emu,
  type ComboRow,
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
import { buttonName, posName } from '@/lib/controls'
import { GLOBAL } from '@/lib/settingsModel'
import { Button, ButtonSize } from '@/design-system/components/button'
import {
  ChoiceCard,
  ChoiceCardLayout,
  ChoiceGroup,
  ChoiceRows,
} from '@/design-system/components/card'
import { FieldNote } from '@/design-system/components/field'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { SectionPage, SectionPageWidth } from '@/design-system/components/section-page'
import { TesterCard } from '@/design-system/components/tester-card'
import ShortcutKeys from './ShortcutKeys.vue'
import { SettingLayout, SettingRow as SettingRowView } from '@/design-system/components/setting-row'
import { connectionText, familyOf, type Device, type DeviceId } from './devices'
import { keyboardRememberLines, padRememberLines } from './shortcutLines'
import { ControlsTab } from './tabs'
import { buttonsUsing } from './tester'
import { posKey, testerKeys } from './testerKeys'
import { useButtonTester } from './useButtonTester'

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
const { touchDensity } = useDeviceLayout()
/** The phone stacks the tester between the rows and the shortcuts (r09-c01-p). */
const stacked = computed(() => touchDensity.value)
/** The desktop's buttons are the small ones (r09-c01-d); the phone's and the TV's the default. */
const small = computed(() => !touchDensity.value && !uiMode.tv)

/** The page's lead names what there is to set: buttons, keys, or both. */
const lead = computed(() => {
  if (props.pads.length === 0) return t('controls.lead.keys')
  return keyboardKeys.value ? t('controls.lead.both') : t('controls.lead.pad')
})

// ---- The devices: a radio group of cards (values as strings: a pad's id or «keyboard») ----
const chosenValue = computed(() =>
  props.device === 'keyboard' ? 'keyboard' : String(props.device.id),
)
function pick(value: unknown) {
  const v = String(value)
  emit('pick', v === 'keyboard' ? 'keyboard' : Number(v))
}

// ---- Bindings in force at «Tutti i giochi»: the shortcuts and what a press does in the game ----
const combos = ref<ComboRow[]>([])
const modifier = ref<Pos>('l3')
const remap = ref<RemapRow[]>([])
async function load() {
  if (isKeyboard.value) return
  try {
    const own = await emu.controls.bindings(family.value, GLOBAL)
    remap.value = own.remap
    combos.value = own.combos
    modifier.value = own.modifier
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
const shortcutsNote = computed(() =>
  isKeyboard.value
    ? undefined
    : t('controls.overview.shortcutsHint', {
        modifier: posName(family.value, modifier.value, false),
      }),
)

// ---- Tester (a controller): what is held lights up; the last press says what it does ----
const keys = computed(() => testerKeys(family.value))
const tester = useButtonTester({
  padId: () => (props.device === 'keyboard' ? null : props.device.id),
  describe: source => ({
    button: posKey(family.value, source as Pos).label,
    action: buttonsUsing(remap.value, source).map(buttonName).join(', ') || undefined,
  }),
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
  <SectionPage as="div" :width="SectionPageWidth.Wide" :title="t('shell.controls')" :lead="lead">
    <ChoiceGroup
      :model-value="chosenValue"
      :aria-label="pads.length > 0 ? t('controls.devices') : t('controls.devicesKeyboard')"
      as-child
      @update:model-value="pick"
    >
      <ChoiceRows>
        <RadioGroupItem v-for="(p, i) in pads" :key="p.id" :value="String(p.id)" as-child>
          <ChoiceCard
            :layout="ChoiceCardLayout.Row"
            :icon="Gamepad2"
            :title="gamepadName(p)"
            :text="connectionText(p)"
            :data-nav-initial="i === 0 ? '' : undefined"
          />
        </RadioGroupItem>
        <RadioGroupItem v-if="keyboardKeys || isKeyboard" value="keyboard" as-child>
          <ChoiceCard
            :layout="ChoiceCardLayout.Row"
            :icon="Keyboard"
            :title="t('controls.keyboard')"
            :text="t('controls.keyboardDetail')"
            :data-nav-initial="pads.length === 0 ? '' : undefined"
          />
        </RadioGroupItem>
      </ChoiceRows>
    </ChoiceGroup>
    <FieldNote v-if="pads.length === 0">{{ t('controls.noPadHelp') }}</FieldNote>

    <div class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-6 touch:grid-cols-1 tv:gap-12">
      <div class="flex min-w-0 flex-col gap-(--d-block-gap)">
        <List>
          <ListItem
            :title="isKeyboard ? t('controls.overview.remapKeys') : t('controls.overview.remap')"
            :sub="t('controls.overview.remapSub')"
            :trail="ListItemTrail.Page"
            @click="emit('open', ControlsTab.Remap)"
          />
          <ListItem
            v-if="!isKeyboard"
            :title="t('controls.overview.sticks')"
            :sub="sticksSub"
            :trail="ListItemTrail.Page"
            @click="emit('open', ControlsTab.Sticks)"
          />
          <ListItem
            v-if="touchEditable && jump"
            :title="t('controls.overview.touch')"
            :sub="t('controls.overview.touchSub')"
            :trail="ListItemTrail.Page"
            @click="jump('touchEditor')"
          />
        </List>

        <TesterCard
          v-if="stacked && !isKeyboard"
          :keys="keys"
          :held="[...tester.held.value]"
          :last="tester.last.value"
        />

        <LabelledBlock
          :title="
            isKeyboard ? t('controls.overview.keyboardKeys') : t('controls.overview.shortcuts')
          "
          :note="shortcutsNote"
        >
          <List>
            <SettingRowView
              v-for="l in lines"
              :key="l.key"
              :title="l.name"
              :layout="SettingLayout.Keep"
            >
              <ShortcutKeys :keys="l.keys" />
            </SettingRowView>
          </List>
          <div v-if="!isKeyboard" class="mt-2 flex">
            <Button
              :size="small ? ButtonSize.Small : ButtonSize.Medium"
              :icon="Pencil"
              @click="emit('open', ControlsTab.Shortcuts)"
            >
              {{ t('controls.overview.editShortcuts') }}
            </Button>
          </div>
        </LabelledBlock>
      </div>

      <TesterCard
        v-if="!stacked && !isKeyboard"
        :keys="keys"
        :held="[...tester.held.value]"
        :last="tester.last.value"
      />
    </div>
  </SectionPage>
</template>
