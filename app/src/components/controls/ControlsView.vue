<script setup lang="ts">
// Settings › «Controller e tastiera» (package SCHERMATE.md «09 · Controller», frames a09-000 …
// a09-016). It opens on the hub C01 (ControlsOverview: the device chosen in a row of cards, the
// rows down to the pages, «Nei menu di EmuDome»); a row opens one page, an inner page with its way
// back (SectionPage `back`): «Rimappa i pulsanti» (C02), «Scorciatoie» (C03), «Stick e grilletti»
// (C04), the device in use under the title. The keyboard has only the remap page: its shortcuts
// are fixed and listed on the hub. With no controller connected the keyboard is the device
// (a09-001), unless the keyboard's keys are not shown (a phone with no physical keyboard used,
// #118): then E05 (NoController, a09-000).
//
// The page draws its content only: the SideNav beside it is the Settings host's. On the phone a
// page comes in over the hub and goes back the same way (shell/pageMotion.ts `innerSlide`).
//
// From Game details › Controlli (L07, the arrival's `game` from the shell's route) it opens on C02
// at «Un gioco» for that game; from Settings' `pad.dev1` / `pad.dev2` (#112) on C02 at «Tutti i
// giochi», on the first controller or the keyboard. A search result for one of the rows drawn
// here (`find`, rows.ts) opens on the view that draws it; from a page opened so, B goes back to
// the results (`results`) instead of the hub.
//
// Controller: the shell's nav scope; this section's own step (nav.ts `useNavSection`): back goes
// from a page to the hub; on the hub back is left to the shell. The tester and the capture field
// read `emu://gamepad-state`, watched while this section is open.
//
// TODO(E06, Trello): unknown controller banner and guided setup screens (14 buttons, saved as an
// SDL mapping). SDL opens as gamepads only the controllers it has a mapping for, so an unknown one
// never reaches this list. The backend is done (#304): `emu.controls.mapping` (`list`, `start`,
// `step`, `cancel`, `save`, `remove`, `onUnmapped` for the banner, `onProgress`, `onEnded`,
// `onSaved`); `supported` false (Android) means no banner and no setup.
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { SettingKey } from '@/emu'
import type { GameFocus } from '@/lib/gameDetails'
import { useErrorSink } from '@/composables/useToasts'
import { useKeyboardKeys } from '@/composables/useKeyboardKeys'
import { focusInitial, useNavSection } from '@/nav'
import { innerSlide } from '@/components/shell/pageMotion'
import { SectionPage, SectionPageWidth } from '@/design-system/components/section-page'
import ControlsOverview from './ControlsOverview.vue'
import ControlsRemap from './ControlsRemap.vue'
import ControlsShortcuts from './ControlsShortcuts.vue'
import ControlsSticks from './ControlsSticks.vue'
import NoController from './NoController.vue'
import {
  captureDeviceOf,
  deviceDetail,
  deviceInUse,
  deviceName,
  familyOf,
  menuBackPos,
  type DeviceId,
} from './devices'
import { isShown, lockReason } from '@/lib/settingsModel'
import { ControlsPage, hasPage, pageAfter } from './pages'
import { controlsPlace } from './rows'
import { useControlsData } from './useControlsData'

const props = defineProps<{
  /** Opened on C02 (the shell's route, read on mount): L07 «Rimappa i pulsanti per questo gioco»
   * for its `game`, or Settings' controller / keyboard rows at «Tutti i giochi» (`keyboard`). */
  arrival: { game: GameFocus | null; keyboard?: boolean } | null
  /** On the phone, C01 is an inner page of Settings with its way back; `leave` when used. In
   * every density the pages grow in Settings' page column, which has the margins and scrolls. */
  settingsBack?: boolean
  /** The setting a search result (or X01) opens here, read on mount. */
  find?: SettingKey | null
  /** `find` came from Settings' own results: its page's way back is to them. */
  returns?: boolean
}>()
const emit = defineEmits<{ leave: []; results: [] }>()
const { t } = useI18n()

const arrival = props.arrival
const gameFocus = arrival?.game ?? null

// The devices are not read yet: the place is asked as if both were there, and the view shows
// what the device in use has.
const place = props.find ? controlsPlace(props.find, { pad: true, keyboard: true }) : null

/** The page open one step below the hub; null = the hub. */
const page = ref<ControlsPage | null>(arrival ? ControlsPage.Remap : (place?.page ?? null))
const root = ref<HTMLElement | null>(null)

/** The chosen device; null = the first controller. */
const chosen = ref<DeviceId | null>(arrival?.keyboard || place?.keyboard ? 'keyboard' : null)
const { schema, globalRows, pads, states } = useControlsData({
  onError: useErrorSink(),
  onPadGone: id => {
    if (chosen.value === id) chosen.value = null
  },
})

/** The keyboard is offered (always on a computer; on the phone once a physical key was used). */
const keyboardKeys = useKeyboardKeys()
/** The device in use: the chosen one, else the first controller, else the keyboard (a09-001). */
const device = computed(
  () => deviceInUse(pads.value, chosen.value) ?? (keyboardKeys.value ? 'keyboard' : null),
)
/** E05's «Usa i controlli touch» leads to Settings › Controlli touch where its `touch.tedit` row
 * opens the editor (a phone; #112). */
const touchEditable = computed(() => {
  const s = schema.value
  const e = s?.entries.find(x => x.key === 'touch.tedit')
  return !!s && !!e && isShown(e, s) && lockReason(e, s, 'global') === null
})
const family = computed(() => familyOf(device.value))
/** E05: no controller and no keyboard to fall back on. */
const empty = computed(() => device.value === null)
/** The page shown: none when the device in use has not got it (a controller unplugged, the
 * keyboard taking its place on a page it has not: back to the hub). */
const shown = computed(() =>
  page.value !== null && !empty.value && hasPage(family.value, page.value) ? page.value : null,
)
// A page hidden by its device leaving is closed: a reconnection leaves the user on the hub.
watch(shown, (now, before) => (page.value = pageAfter(page.value, now, before)))
/** The menu's «back» (`pad.confirm`): B held 1 s cancels a capture. */
const captureDevice = computed(() =>
  captureDeviceOf(device.value, menuBackPos(globalRows.value['pad.confirm']?.value)),
)

const TITLES = {
  [ControlsPage.Remap]: 'controls.overview.remap',
  [ControlsPage.Shortcuts]: 'controls.overview.shortcuts',
  [ControlsPage.Sticks]: 'controls.overview.sticks',
} as const
const pageTitle = computed(() =>
  shown.value === ControlsPage.Remap && family.value === 'keyboard'
    ? t('controls.overview.remapKeys')
    : t(TITLES[shown.value ?? ControlsPage.Remap]),
)
/** «GamePad Ultra 2C · Collegato · batteria 80 %»: the device the page changes. */
const pageLead = computed(() => `${deviceName(device.value)} · ${deviceDetail(device.value)}`)

/** The focus goes to the first control of the view just shown: on a page its first control
 * (`data-controls-first`; remap's rows take it when they arrive), on the hub its mark. */
async function focusView() {
  await nextTick()
  if (!root.value) return
  const first = [...root.value.querySelectorAll<HTMLElement>('[data-controls-first]')].find(
    el => !el.closest('[inert]'),
  )
  focusInitial(first ?? root.value)
}
/** The hub → a page on the device in use. */
function open(to: ControlsPage) {
  page.value = to
  void focusView()
}
/** Back from a page to the hub (from the page a search result opened, to the results); false
 * when already on the hub (the shell then goes on). */
function back(): boolean {
  if (shown.value === null) return false
  // `returns` falls when Settings forgets the search (its category picked again): to the hub then.
  if (props.returns && shown.value === place?.page) {
    emit('results')
    return true
  }
  page.value = null
  void focusView()
  return true
}
useNavSection(root, { back })
</script>

<template>
  <div
    ref="root"
    :class="
      settingsBack
        ? 'relative flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip'
        : 'relative flex min-h-0 min-w-0 flex-1 flex-col'
    "
  >
    <Transition v-bind="innerSlide(!!settingsBack, shown !== null)">
      <NoController
        v-if="empty"
        :touch-editable="touchEditable"
        :back="props.settingsBack"
        @back="emit('leave')"
      />

      <ControlsOverview
        v-else-if="shown === null && device"
        :pads="pads"
        :device="device"
        :global-rows="globalRows"
        :schema="schema"
        :back="props.settingsBack"
        @back="emit('leave')"
        @pick="d => (chosen = d)"
        @open="open"
      />

      <SectionPage
        v-else
        as="div"
        :width="SectionPageWidth.Wide"
        :title="pageTitle"
        :lead="pageLead"
        grow
        back
        @back="back"
      >
        <template v-if="schema">
          <ControlsRemap
            v-if="shown === ControlsPage.Remap"
            :key="`remap-${family}`"
            :family="family"
            :device="captureDevice"
            :states="states"
            :global-rows="globalRows"
            :game="gameFocus"
          />
          <ControlsShortcuts
            v-else-if="shown === ControlsPage.Shortcuts"
            :family="family"
            :device="captureDevice"
            :states="states"
            :schema="schema"
            :global-rows="globalRows"
          />
          <ControlsSticks
            v-else
            :device="captureDevice"
            :states="states"
            :schema="schema"
            :global-rows="globalRows"
          />
        </template>
      </SectionPage>
    </Transition>
  </div>
</template>
