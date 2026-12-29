<script setup lang="ts">
// C01 «Controller e tastiera» (package SCHERMATE.md «09 · Controller»: a09-002, a09-003 phone,
// a09-005 on its side, a09-006 desktop, a09-015 TV; with the keyboard alone a09-001): the devices
// as a row of choice cards (the chosen one has the check; the rest of the page follows it), then
// the rows down to the pages: «Rimappa i pulsanti», «Scorciatoie», «Stick e grilletti» (C02–C04),
// then «Nei menu di EmuDome» (`pad.confirm`, `pad.repeat`, Settings' rows at «Tutti i giochi»).
// The keyboard has only «Rimappa i tasti», then its fixed keys, «Scorciatoie da tastiera» (the one
// table of keyboard.ts, never a list here), with the key table's and the input display's switches
// (C03's keyboard tab before the redesign, which the package no longer has).
// Kept from before the redesign, not drawn in the frames: «In uso» on the first controller (the
// one the game reads).
import { computed, watch } from 'vue'
import { RadioGroupItem } from 'reka-ui'
import { useI18n } from '@/i18n/typed'
import { Gamepad2, Keyboard } from '@lucide/vue'
import type { PadInfo, SettingEntry, SettingRow, SettingsSchema } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { useKeyboardKeys } from '@/composables/useKeyboardKeys'
import { gamepadName } from '@/i18n/labels'
import { posName } from '@/lib/controls'
import { isShown } from '@/lib/settingsModel'
import { Badge, BadgeTone } from '@/design-system/components/badge'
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
import { SettingLayout, SettingRow as KeyRow } from '@/design-system/components/setting-row'
import SettingRowView from '@/components/settings/SettingRow.vue'
import ShortcutKeys from './ShortcutKeys.vue'
import { connectionText, familyOf, type Device, type DeviceId } from './devices'
import { ControlsPage } from './pages'
import { keyboardRememberLines } from './shortcutLines'
import { useGlobalSettings } from './useGlobalSettings'
import { KEYBOARD_ROWS, MENU_ROWS } from './rows'
import { useOverviewBindings } from './useOverviewBindings'

const props = defineProps<{
  pads: PadInfo[]
  /** The device chosen in this section. */
  device: Device
  globalRows: Record<string, SettingRow>
  schema: SettingsSchema | null
  /** An inner page of Settings on the phone (a09-002), where the page sits in Settings' scrolling
   * column: it grows, no margins of its own. */
  back?: boolean
}>()
const emit = defineEmits<{
  back: []
  pick: [DeviceId]
  /** Go one step down: C02 remap, C03 shortcuts, C04 sticks. */
  open: [ControlsPage]
}>()
const { t } = useI18n()
const settings = useGlobalSettings(useErrorSink())

const family = computed(() => familyOf(props.device))
const isKeyboard = computed(() => props.device === 'keyboard')
/** The keyboard's card: on the phone only once a physical keyboard was used (#118). */
const keyboardKeys = useKeyboardKeys()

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

// ---- The rows' lines: the shortcut button in force, the dead zone and the triggers ----
const { modifier, load } = useOverviewBindings(family)
watch(
  () => props.globalRows['pad.mod']?.value,
  () => void load(),
)
const shortcutsSub = computed(() =>
  t('controls.overview.shortcutsSub', { modifier: posName(family.value, modifier.value, false) }),
)
const sticksSub = computed(() =>
  t('controls.overview.sticksSub', {
    dead: Number(props.globalRows['pad.dead']?.value ?? 15),
    trig: Number(props.globalRows['pad.trig']?.value ?? 50),
  }),
)

// ---- Settings' rows shown here, at «Tutti i giochi» (those the catalogue shows) ----
function entries(keys: readonly string[]): SettingEntry[] {
  const s = props.schema
  if (!s) return []
  return keys
    .map(k => s.entries.find(e => e.key === k))
    .filter((e): e is SettingEntry => !!e && isShown(e, s))
}
/** «Nei menu di EmuDome» (a controller): moved here from C04 «Menu». */
const menuEntries = computed(() => entries(MENU_ROWS))
/** The keyboard: the key table's and the input display's switches. */
const keyEntries = computed(() => entries(KEYBOARD_ROWS))
const keyLines = computed(() => keyboardRememberLines())
</script>

<template>
  <SectionPage
    as="div"
    :width="SectionPageWidth.Wide"
    :title="t('shell.controls')"
    :lead="lead"
    grow
    :back="back"
    @back="emit('back')"
  >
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
            :data-nav-initial="i === 0 ? '' : undefined"
          >
            {{ connectionText(p) }}
            <!-- The first controller is the one the game reads. -->
            <Badge v-if="i === 0" :tone="BadgeTone.Success">{{
              t('controls.overview.inUse')
            }}</Badge>
          </ChoiceCard>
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

    <List>
      <ListItem
        :title="isKeyboard ? t('controls.overview.remapKeys') : t('controls.overview.remap')"
        :sub="t('controls.overview.remapSub')"
        :trail="ListItemTrail.Page"
        @click="emit('open', ControlsPage.Remap)"
      />
      <template v-if="!isKeyboard">
        <ListItem
          :title="t('controls.overview.shortcuts')"
          :sub="shortcutsSub"
          :trail="ListItemTrail.Page"
          @click="emit('open', ControlsPage.Shortcuts)"
        />
        <ListItem
          :title="t('controls.overview.sticks')"
          :sub="sticksSub"
          :trail="ListItemTrail.Page"
          @click="emit('open', ControlsPage.Sticks)"
        />
      </template>
    </List>

    <template v-if="schema">
      <LabelledBlock
        v-if="!isKeyboard && menuEntries.length > 0"
        :title="t('controls.overview.menus')"
      >
        <List>
          <SettingRowView
            v-for="e in menuEntries"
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
      </LabelledBlock>

      <LabelledBlock v-if="isKeyboard" :title="t('controls.overview.keyboardShortcuts')">
        <List>
          <KeyRow v-for="l in keyLines" :key="l.key" :title="l.name" :layout="SettingLayout.Keep">
            <ShortcutKeys :keys="l.keys" />
          </KeyRow>
        </List>
        <List v-if="keyEntries.length > 0">
          <SettingRowView
            v-for="e in keyEntries"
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
      </LabelledBlock>
    </template>
  </SectionPage>
</template>
