<script setup lang="ts">
// The app's frame outside the game (Kit «AppShell», `ed-shell`): the Navigation, the top bar, the
// page, and in TV the keys' bar, in the three densities. The game is not in it (full screen, the
// quick menu over it).
//
// Slots:
// - `nav`: the Navigation (its own look per density). Desktop: the side bar down the whole height;
//   phone: the tab bar at the bottom (on its side, `rail`, the column on the left); TV: the tabs
//   in the head's middle.
// - `bar`: what the top bar holds besides the title and the bell. Desktop: the search everywhere
//   (InputTrigger, «Cerca giochi, azioni e impostazioni», Ctrl K), centred, 400 × 36 on `tonal`.
//   Phone: at most one page action (an icon Button) and the lens, in this order.
// - `end`: the bell (Button with its count), at the far right in every density (in TV after
//   the controller's name).
// - default: the page (SectionPage), which scrolls by itself.
// - `hints`: TV's ButtonBar, at the bottom.
// Props:
// - `title`: the page's title, which the phone shows in its top bar (SectionPage hides its own).
// - `back`: on the phone on its side, a subpage's way back in the bar before the title, named
//   after the page it goes back to («Indietro: Impostazioni»); emits `back`.
// - `device`: TV, the connected controller's name at the head's end.
// - `rail`: the phone on its side (the section column on the left).
// - `game`: the phone's bar in the game's light (`--game`), under the details' Scene.
//
// The haze of the cover in front (`cover-1/2/3` on an ancestor) lies behind the page on the
// desktop and under the whole frame in TV. The focus follows the order on screen: Navigation, bar,
// page, keys on the desktop and in TV; bar, page, Navigation on the phone upright.
import { computed, ref, useSlots } from 'vue'
import { ChevronLeft, Gamepad2 } from '@lucide/vue'
import { useDsTexts } from '@/design-system/lib/texts'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { ShellLayout, useShellLayout } from './appShell'
import {
  SHELL_BACK,
  SHELL_DEVICE,
  SHELL_DEVICE_ICON,
  SHELL_END,
  SHELL_HAZE,
  SHELL_HINTS,
  SHELL_MAIN,
  SHELL_TITLE,
  appShellVariants,
  shellBarVariants,
  shellNavVariants,
} from './variants'

const props = defineProps<{
  title?: string
  back?: string
  device?: string
  rail?: boolean
  game?: boolean
}>()
const emit = defineEmits<{ back: [] }>()

const slots = useSlots()
const texts = useDsTexts()
const root = ref<HTMLElement | null>(null)
const layout = useShellLayout(root)
// Where the Navigation goes in the order: first (desktop, the phone on its side), last (the phone
// upright), inside the head (TV).
const navFirst = computed(
  () => layout.value === ShellLayout.Desk || (layout.value === ShellLayout.Touch && props.rail),
)
const navLast = computed(() => layout.value === ShellLayout.Touch && !props.rail)
const navInBar = computed(() => layout.value === ShellLayout.Tv)
const backName = computed(() => texts.value.shellBack.replace('{name}', props.back ?? ''))
const navClass = computed(() => shellNavVariants({ rail: props.rail }))
</script>

<template>
  <div ref="root" data-slot="ed-shell" :class="appShellVariants({ rail })">
    <div v-if="navFirst && slots.nav" data-slot="ed-shell__nav" :class="navClass">
      <slot name="nav" />
    </div>
    <div data-slot="ed-shell__bar" :class="shellBarVariants({ end: !!slots.end, game })">
      <Button
        v-if="back && layout === ShellLayout.Touch"
        :emphasis="ButtonEmphasis.Low"
        :icon="ChevronLeft"
        :label="backName"
        :class="SHELL_BACK"
        @click="emit('back')"
      />
      <h1 v-if="title" data-slot="ed-page__title" :class="SHELL_TITLE">{{ title }}</h1>
      <div v-if="navInBar && slots.nav" data-slot="ed-shell__nav" :class="navClass">
        <slot name="nav" />
      </div>
      <slot name="bar" />
      <!-- TV: the controller's name, then the bell at the far right (one cell of the head). -->
      <span v-if="slots.end || device" data-slot="ed-shell__end" :class="SHELL_END">
        <span v-if="device" data-slot="ed-shell__device" :class="SHELL_DEVICE">
          <Gamepad2 :class="SHELL_DEVICE_ICON" aria-hidden="true" />
          <span>{{ device }}</span>
        </span>
        <slot name="end" />
      </span>
    </div>
    <div data-slot="ed-shell__main" :class="SHELL_MAIN">
      <div data-slot="ed-haze" aria-hidden="true" :class="SHELL_HAZE" />
      <slot />
    </div>
    <div v-if="navLast && slots.nav" data-slot="ed-shell__nav" :class="navClass">
      <slot name="nav" />
    </div>
    <div v-if="slots.hints" :class="SHELL_HINTS"><slot name="hints" /></div>
  </div>
</template>
