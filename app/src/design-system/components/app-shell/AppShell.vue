<script setup lang="ts">
// The app's frame outside the game (Kit «AppShell», `ed-shell`): the Navigation, the top bar, the
// page, and in TV the keys' bar, in the three densities. The game is not in it (full screen, the
// quick menu over it).
//
// Slots:
// - `nav`: the Navigation (its own look per density). Desktop: the side bar down the whole height;
//   phone: the tab bar at the bottom (on its side, `rail`, the column on the camera's side); TV:
//   the tabs in the head's middle. Only at the sections' roots: a phone subpage passes none, and
//   its page then scrolls to the screen's edge with the safe area as room at its end.
// - `bar`: what the top bar holds besides the title. Desktop: the search everywhere (InputTrigger),
//   centred. Phone: the page's actions (the Library's «Aggiungi giochi», the lens), in this order;
//   with `back`, at the end of the row (`ed-appbar__actions`).
// - `end`: at the far right in every density: the Cloud's state (CloudStatus) then the bell on the
//   desktop, the Cloud's state on the phone's Library; in TV the Cloud's label before the
//   controller's name (`ed-shell__status`).
// - default: the page (SectionPage), which scrolls by itself.
// - `hints`: TV's ButtonBar, at the bottom.
// Props:
// - `title`: the page's title, which the phone shows in its top bar (SectionPage hides its own).
// - An inner page inside (a SectionPage with `back`, innerPage.ts) does the same as `back` with its
//   own title and way back, and the `bar` slot is told (`inner`) so it leaves out the lens.
// - `back`: an inner page (package DS.md §4 «AppShell»): on the phone the bar is the AppBar's
//   (`ed-shell__bar ed-appbar`), the way back «Indietro» (`ed-appbar__back`, emits `back`), the title
//   on its row, the actions at the end. The desktop draws an inner page's AppBar in the page; TV
//   has no way back on screen (B goes back).
// - `device`: TV, the connected controller's name at the head's end.
// - `rail`: the phone on its side (the section column); `railEnd`: that column at the end, on the
//   right, where the camera is (Ridisegno 2 · 05; the package draws the camera on the left).
// - `game`: the phone's bar in the game's light (`--game`), under the details' Scene.
//
// The haze of the cover in front (`cover-1/2/3` on an ancestor) lies behind the page on the
// desktop and under the whole frame in TV, where the page wants it (`haze`, on by default): the
// frames draw it on the Library and what opens over it only, never on Settings or a game's details.
// The focus follows the order on screen: Navigation, bar, page, keys on the desktop and in TV; bar,
// page, Navigation on the phone upright.
import { computed, ref, useSlots } from 'vue'
import { Gamepad2 } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { ShellLayout, useShellLayout } from './appShell'
import AppBarBack from './AppBarBack.vue'
import { provideInnerPages } from './innerPage'
import {
  APPBAR_ACTIONS,
  APPBAR_TITLE,
  SHELL_DEVICE,
  SHELL_DEVICE_ICON,
  SHELL_END,
  SHELL_HAZE,
  SHELL_HINTS,
  SHELL_TITLE,
  ShellNotch,
  appShellVariants,
  shellBarVariants,
  shellMainVariants,
  shellNavVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    title?: string
    back?: boolean
    device?: string
    rail?: boolean
    railEnd?: boolean
    game?: boolean
    haze?: boolean
  }>(),
  { haze: true },
)
const emit = defineEmits<{ back: [] }>()

const slots = useSlots()
const root = ref<HTMLElement | null>(null)
const layout = useShellLayout(root)
// Where the Navigation goes in the order: first (desktop, the phone on its side), last (the phone
// upright, and on its side with the column at the end), inside the head (TV).
const touchLayout = computed(() => layout.value === ShellLayout.Touch)
const railEnd = computed(() => !!props.rail && !!props.railEnd)
const navFirst = computed(
  () => layout.value === ShellLayout.Desk || (touchLayout.value && !!props.rail && !railEnd.value),
)
const navLast = computed(() => touchLayout.value && (!props.rail || railEnd.value))
const navInBar = computed(() => layout.value === ShellLayout.Tv)
// Ridisegno 2 · 05: an inner page in the page (a SectionPage with `back`, innerPage.ts) makes the
// phone's bar its AppBar, with its title and its way back, and takes the Navigation away.
const inner = provideInnerPages()
// The AppBar's row: the phone's inner page only.
const appbar = computed(() => touchLayout.value && (!!props.back || inner.value !== null))
const own = computed(() => appbar.value && !!inner.value?.own)
const barTitle = computed(() => (appbar.value && inner.value ? inner.value.title : props.title))
// A page told from inside goes before the shell's own `back` (a page within an inner page).
function goBack() {
  if (inner.value) inner.value.back()
  else emit('back')
}
// Plain functions read at render, not computeds: `useSlots()` is not reactive, so a computed over
// a slot keeps its first answer when the caller adds or drops the slot (a phone's details drop
// the Navigation and get it back).
const hasNav = () => !!slots.nav && !appbar.value
const navClass = computed(() => shellNavVariants({ rail: props.rail, end: railEnd.value }))
// On its side with no column (an inner page, a game's details), the frame keeps the notch's
// side clear itself: the column held that inset.
const frameClass = () =>
  appShellVariants({
    rail: !!props.rail && hasNav(),
    end: railEnd.value && hasNav(),
    notch:
      !props.rail || hasNav() ? ShellNotch.None : railEnd.value ? ShellNotch.End : ShellNotch.Start,
  })
const barClass = () =>
  cn(
    shellBarVariants({ end: !!slots.end, game: props.game, appbar: appbar.value }),
    own.value && 'touch:min-h-0 touch:p-0 touch:pt-safe-top-touch',
  )
const mainClass = () => shellMainVariants({ bare: !hasNav() })
</script>

<template>
  <!-- On its side with no Navigation the frame is one column (bundle.css 1949-1950). -->
  <div ref="root" data-slot="ed-shell" :class="frameClass()">
    <div v-if="navFirst && hasNav()" data-slot="ed-shell__nav" :class="navClass">
      <slot name="nav" />
    </div>
    <div data-slot="ed-shell__bar" :class="barClass()">
      <template v-if="own" />
      <template v-else-if="appbar">
        <AppBarBack @back="goBack" />
        <h1 v-if="barTitle" data-slot="ed-appbar__title" :class="APPBAR_TITLE">{{ barTitle }}</h1>
        <div v-if="slots.bar" data-slot="ed-appbar__actions" :class="APPBAR_ACTIONS">
          <slot name="bar" :inner="appbar" />
        </div>
      </template>
      <template v-else>
        <h1 v-if="title" data-slot="ed-page__title" :class="SHELL_TITLE">{{ title }}</h1>
        <div v-if="navInBar && hasNav()" data-slot="ed-shell__nav" :class="navClass">
          <slot name="nav" />
        </div>
        <slot name="bar" :inner="appbar" />
      </template>
      <!-- TV: the Cloud's label, then the controller's name (one cell of the head). -->
      <span v-if="!own && (slots.end || device)" data-slot="ed-shell__end" :class="SHELL_END">
        <slot name="end" />
        <span v-if="device" data-slot="ed-shell__device" :class="SHELL_DEVICE">
          <Gamepad2 :class="SHELL_DEVICE_ICON" aria-hidden="true" />
          <span>{{ device }}</span>
        </span>
      </span>
    </div>
    <div data-slot="ed-shell__main" :class="mainClass()">
      <div v-if="haze" data-slot="ed-haze" aria-hidden="true" :class="SHELL_HAZE" />
      <slot />
    </div>
    <div v-if="navLast && hasNav()" data-slot="ed-shell__nav" :class="navClass">
      <slot name="nav" />
    </div>
    <div v-if="slots.hints" :class="SHELL_HINTS"><slot name="hints" /></div>
  </div>
</template>
