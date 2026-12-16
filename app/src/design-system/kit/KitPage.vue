<script setup lang="ts">
// The Kit page of the new design system (development only, `#kit`, main.ts): the Kit's foundations,
// every component card and the feature samples (kit/features/), in the theme, accent, density and
// accessibility switches chosen at the top, with the review board's index (review.ts). The old
// design system's page is `#kit-legacy`.
// Its labels are plain text, not i18n: the page never ships (scripts/check exempts the Kit pages
// from the visible-text gate, and from that only).
import { computed, reactive, ref, watchEffect, type Component } from 'vue'
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui'
import { dispatchNav, keyToNav, showFocusRing, useNavScope } from '@/nav'
import { ACCENT_IDS } from '@/design-system/lib/accent'
import {
  KitDensity,
  KitOrientation,
  KitTheme,
  provideKit,
  type KitState,
} from '@/design-system/kit/kitState'
import { KitGroup, provideKitBoard, SECTION_GROUPS } from '@/design-system/kit/review'
import KitIndex from '@/design-system/kit/KitIndex.vue'
import KitSection from '@/design-system/kit/KitSection.vue'

// Every section, found by its file name (`sections/<Name>Section.vue`, the section's id and title;
// `features/<Name>Feature.vue` for the feature samples): a card that adds a component adds its file
// and its name in review.ts's groups, and touches no list here. In the Kit's group order.
const files = import.meta.glob<Component>(['./sections/*Section.vue', './features/*Feature.vue'], {
  eager: true,
  import: 'default',
})
const groupOrder = Object.values(KitGroup)
const sections = Object.entries(files)
  .map(([file, component]) => {
    const name = file.replace(/^.*\/(\w+)(Section|Feature)\.vue$/, '$1')
    const feature = file.includes('/features/')
    const id = feature ? `feature-${name.toLowerCase()}` : name.toLowerCase()
    const group = feature ? KitGroup.Features : (SECTION_GROUPS[name] ?? KitGroup.Base)
    return { id, name, group, component }
  })
  .sort(
    (a, b) =>
      groupOrder.indexOf(a.group) - groupOrder.indexOf(b.group) || a.name.localeCompare(b.name),
  )

// The densities of the switch: the phone on its side is the touch density in landscape.
const DensityChoice = { ...KitDensity, TouchLandscape: 'touch-land' } as const
type DensityChoice = (typeof DensityChoice)[keyof typeof DensityChoice]

// The page's URL can choose them (`?theme=light&accent=iris&density=touch-land&transp&motion`),
// and `?nav` shows the focus ring at once (the states drawn with `data-nav-focus`): a headless
// comparison has no key to press.
const query = new URLSearchParams(window.location.search)
const pick = <T extends string>(values: readonly T[], name: string, fallback: T): T =>
  values.find(v => v === query.get(name)) ?? fallback
const densityAtLoad = pick(Object.values(DensityChoice), 'density', DensityChoice.Desktop)
const landAtLoad = densityAtLoad === DensityChoice.TouchLandscape
const state = reactive<KitState>({
  theme: pick(Object.values(KitTheme), 'theme', KitTheme.Dark),
  accent: pick(ACCENT_IDS, 'accent', 'dome'),
  density: landAtLoad ? KitDensity.Touch : (densityAtLoad as KitDensity),
  orientation: landAtLoad ? KitOrientation.Landscape : KitOrientation.Portrait,
  reduceTransparency: query.has('transp'),
  reduceMotion: query.has('motion'),
})
provideKit(state)
const board = provideKitBoard()
if (query.has('nav')) showFocusRing()

const density = computed<DensityChoice>({
  get: () =>
    state.density === KitDensity.Touch && state.orientation === KitOrientation.Landscape
      ? DensityChoice.TouchLandscape
      : state.density,
  set: v => {
    state.density = v === DensityChoice.TouchLandscape ? KitDensity.Touch : v
    state.orientation =
      v === DensityChoice.TouchLandscape ? KitOrientation.Landscape : KitOrientation.Portrait
  },
})
const DENSITY_LABELS: Record<DensityChoice, string> = {
  [DensityChoice.Desktop]: 'Scrivania',
  [DensityChoice.Touch]: 'Telefono',
  [DensityChoice.TouchLandscape]: 'Telefono orizzontale',
  [DensityChoice.Tv]: 'TV',
}
const THEME_LABELS: Record<KitTheme, string> = {
  [KitTheme.Dark]: 'Scuro',
  [KitTheme.Black]: 'Nero',
  [KitTheme.Light]: 'Chiaro',
}

// «Riduci la trasparenza» and «Riduci le animazioni» are the app's own switches: their rules key on
// <html> (styles.css, `motion-ok:`), so the page sets them there, as appearance.ts does.
const Reduce = { Transparency: 'transp', Motion: 'motion' } as const
const reduce = computed<string[]>({
  get: () => [
    ...(state.reduceTransparency ? [Reduce.Transparency] : []),
    ...(state.reduceMotion ? [Reduce.Motion] : []),
  ],
  set: v => {
    state.reduceTransparency = v.includes(Reduce.Transparency)
    state.reduceMotion = v.includes(Reduce.Motion)
  },
})
watchEffect(() => {
  const root = document.documentElement
  if (state.reduceTransparency) root.dataset.transp = 'reduce'
  else delete root.dataset.transp
  if (state.reduceMotion) root.dataset.motion = 'reduce'
  else delete root.dataset.motion
})

const attrs = computed(() => ({
  'data-theme': state.theme,
  'data-accent': state.accent,
  'data-density': state.density === KitDensity.Touch ? 'touch' : undefined,
  'data-layout': state.density === KitDensity.Tv ? 'tv' : undefined,
}))

// The page stands in for App.vue: arrows and Enter become nav steps.
window.addEventListener('keydown', e => {
  const nav = keyToNav(e)
  if (!nav) return
  e.preventDefault()
  dispatchNav(nav)
})
const root = ref<HTMLElement | null>(null)
useNavScope(root, { autofocus: true })

const toggle =
  'h-control-sm rounded-full px-3 text-label text-ink-muted bg-tonal hover:bg-tonal-hover data-[state=on]:bg-selected data-[state=on]:text-on-selected'
</script>

<template>
  <main ref="root" v-bind="attrs" class="h-full overflow-y-auto bg-bg font-sans text-body text-ink">
    <header class="sticky top-0 z-sticky flex flex-wrap items-center gap-4 px-8 py-3 glass-thin">
      <h1 class="m-0 text-heading">EmuDome · Kit</h1>
      <ToggleGroupRoot v-model="state.theme" type="single" aria-label="Tema" class="flex gap-1">
        <ToggleGroupItem
          v-for="t in Object.values(KitTheme)"
          :key="t"
          :value="t"
          :class="toggle"
          data-nav-initial
          >{{ THEME_LABELS[t] }}</ToggleGroupItem
        >
      </ToggleGroupRoot>
      <ToggleGroupRoot v-model="state.accent" type="single" aria-label="Accento" class="flex gap-1">
        <ToggleGroupItem v-for="a in ACCENT_IDS" :key="a" :value="a" :class="toggle">{{
          a
        }}</ToggleGroupItem>
      </ToggleGroupRoot>
      <ToggleGroupRoot v-model="density" type="single" aria-label="Densità" class="flex gap-1">
        <ToggleGroupItem v-for="(label, d) in DENSITY_LABELS" :key="d" :value="d" :class="toggle">{{
          label
        }}</ToggleGroupItem>
      </ToggleGroupRoot>
      <ToggleGroupRoot
        v-model="reduce"
        type="multiple"
        aria-label="Accessibilità"
        class="flex gap-1"
      >
        <ToggleGroupItem :value="Reduce.Transparency" :class="toggle"
          >Riduci la trasparenza</ToggleGroupItem
        >
        <ToggleGroupItem :value="Reduce.Motion" :class="toggle"
          >Riduci le animazioni</ToggleGroupItem
        >
      </ToggleGroupRoot>
    </header>
    <KitIndex v-model:only-open="board.onlyOpen.value" :sections="board.sections" />
    <KitSection
      v-for="s in sections"
      :id="s.id"
      :key="s.id"
      :name="s.name"
      :group="s.group"
      :component="s.component"
    />
  </main>
</template>
