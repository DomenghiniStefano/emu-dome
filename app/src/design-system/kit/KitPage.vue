<script setup lang="ts">
// The Kit page of the new design system (development only, `#kit`, main.ts): the Kit's foundations
// and, as each card of the redesign adds them, its components, in the theme, accent and density
// chosen at the top. The old design system's page is `#kit-legacy`.
// Its labels are plain text, not i18n: the page never ships (scripts/check exempts the Kit pages
// from the visible-text gate, and from that only).
import { computed, reactive, ref, type Component } from 'vue'
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui'
import { dispatchNav, keyToNav, showFocusRing, useNavScope } from '@/nav'
import { ACCENT_IDS } from '@/design-system/lib/accent'
import { KitDensity, KitTheme, provideKit, type KitState } from '@/design-system/kit/kitState'

// Every section, found by its file name (`sections/<Name>Section.vue`, the section's id and title):
// a card that adds a component adds its file and touches no list here. Foundations first.
const modules = import.meta.glob<Component>('./sections/*Section.vue', {
  eager: true,
  import: 'default',
})
const sections = Object.entries(modules)
  .map(([file, component]) => {
    const name = file.replace(/^.*\/(\w+)Section\.vue$/, '$1')
    return { id: name.toLowerCase(), name, component }
  })
  .sort(
    (a, b) =>
      Number(b.name === 'Foundations') - Number(a.name === 'Foundations') ||
      a.name.localeCompare(b.name),
  )

// The page's URL can choose them (`?theme=light&accent=iris&density=tv`), and `?nav` shows the focus
// ring at once (the states drawn with `data-nav-focus`): a headless comparison has no key to press.
const query = new URLSearchParams(window.location.search)
const pick = <T extends string>(values: readonly T[], name: string, fallback: T): T =>
  values.find(v => v === query.get(name)) ?? fallback
const state = reactive<KitState>({
  theme: pick(Object.values(KitTheme), 'theme', KitTheme.Dark),
  accent: pick(ACCENT_IDS, 'accent', 'dome'),
  density: pick(Object.values(KitDensity), 'density', KitDensity.Desktop),
})
provideKit(state)
if (query.has('nav')) showFocusRing()

const themes = Object.values(KitTheme)
const densities = Object.values(KitDensity)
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
        <ToggleGroupItem v-for="t in themes" :key="t" :value="t" :class="toggle" data-nav-initial>{{
          t
        }}</ToggleGroupItem>
      </ToggleGroupRoot>
      <ToggleGroupRoot v-model="state.accent" type="single" aria-label="Accento" class="flex gap-1">
        <ToggleGroupItem v-for="a in ACCENT_IDS" :key="a" :value="a" :class="toggle">{{
          a
        }}</ToggleGroupItem>
      </ToggleGroupRoot>
      <ToggleGroupRoot
        v-model="state.density"
        type="single"
        aria-label="Densità"
        class="flex gap-1"
      >
        <ToggleGroupItem v-for="d in densities" :key="d" :value="d" :class="toggle">{{
          d
        }}</ToggleGroupItem>
      </ToggleGroupRoot>
      <nav class="flex flex-wrap gap-3">
        <a
          v-for="s in sections"
          :key="s.id"
          :href="`#kit/${s.id}`"
          class="text-label text-accent-text"
          @click.prevent="root?.querySelector(`#${s.id}`)?.scrollIntoView()"
          >{{ s.name }}</a
        >
      </nav>
    </header>
    <section v-for="s in sections" :id="s.id" :key="s.id" class="flex flex-col gap-6 px-8 py-8">
      <h2 class="m-0 text-title">{{ s.name }}</h2>
      <component :is="s.component" />
    </section>
  </main>
</template>
