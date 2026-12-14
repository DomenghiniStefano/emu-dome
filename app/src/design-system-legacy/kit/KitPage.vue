<script setup lang="ts">
// The Kit page (development only, `#kit-legacy`, main.ts): every primitive of src/design-system-legacy/components and the
// main feature components (kit/features/) in every state side by side, each with its review issues
// (KitIssue: problem, now / proposal, solution), in each of the three themes. Fully usable with the arrows / Enter (and the
// controller inside the app): it is a nav scope like any screen, which is how each primitive's
// navigation is checked by hand. Its labels are plain text, not i18n: the page never ships
// (scripts/check exempts src/design-system-legacy/kit/ from the visible-text gate, and from that only).
import { ref, watch } from 'vue'
import { ACCENT_SWATCHES, accentTokens, DEFAULT_ACCENT } from '@/design-system-legacy/lib/accent'
import { Segmented, SegmentedItem } from '@/design-system-legacy/components/segmented'
import { dispatchNav, keyToNav, useNavScope } from '@/nav'
import BadgeSection from '@/design-system-legacy/kit/sections/BadgeSection.vue'
import ButtonSection from '@/design-system-legacy/kit/sections/ButtonSection.vue'
import ButtonIconSection from '@/design-system-legacy/kit/sections/ButtonIconSection.vue'
import CaptureFieldSection from '@/design-system-legacy/kit/sections/CaptureFieldSection.vue'
import CardSection from '@/design-system-legacy/kit/sections/CardSection.vue'
import ChipSection from '@/design-system-legacy/kit/sections/ChipSection.vue'
import DateTimeFieldSection from '@/design-system-legacy/kit/sections/DateTimeFieldSection.vue'
import ClosingStripSection from '@/design-system-legacy/kit/sections/ClosingStripSection.vue'
import DialogSection from '@/design-system-legacy/kit/sections/DialogSection.vue'
import EmptyStateSection from '@/design-system-legacy/kit/sections/EmptyStateSection.vue'
import HeadingSection from '@/design-system-legacy/kit/sections/HeadingSection.vue'
import PopoverSection from '@/design-system-legacy/kit/sections/PopoverSection.vue'
import ProgressSection from '@/design-system-legacy/kit/sections/ProgressSection.vue'
import RadioGroupSection from '@/design-system-legacy/kit/sections/RadioGroupSection.vue'
import SearchFieldSection from '@/design-system-legacy/kit/sections/SearchFieldSection.vue'
import InputSection from '@/design-system-legacy/kit/sections/InputSection.vue'
import SectionPageSection from '@/design-system-legacy/kit/sections/SectionPageSection.vue'
import SegmentedSection from '@/design-system-legacy/kit/sections/SegmentedSection.vue'
import SelectSection from '@/design-system-legacy/kit/sections/SelectSection.vue'
import SliderSection from '@/design-system-legacy/kit/sections/SliderSection.vue'
import SwitchSection from '@/design-system-legacy/kit/sections/SwitchSection.vue'
import TabsSection from '@/design-system-legacy/kit/sections/TabsSection.vue'
import CheckboxSection from '@/design-system-legacy/kit/sections/CheckboxSection.vue'
import DropdownMenuSection from '@/design-system-legacy/kit/sections/DropdownMenuSection.vue'
import KbdSection from '@/design-system-legacy/kit/sections/KbdSection.vue'
import LabelledBlockSection from '@/design-system-legacy/kit/sections/LabelledBlockSection.vue'
import LinkRowSection from '@/design-system-legacy/kit/sections/LinkRowSection.vue'
import StatTileSection from '@/design-system-legacy/kit/sections/StatTileSection.vue'
import TooltipSection from '@/design-system-legacy/kit/sections/TooltipSection.vue'
import GameGroup from '@/design-system-legacy/kit/features/game/GameGroup.vue'
import LibraryGroup from '@/design-system-legacy/kit/features/library/LibraryGroup.vue'
import SettingsGroup from '@/design-system-legacy/kit/features/settings/SettingsGroup.vue'
import KitIndex from '@/design-system-legacy/kit/KitIndex.vue'
import { KIT_GROUP_TITLES, KitGroup, provideKitBoard } from '@/design-system-legacy/kit/review'

const theme = ref(document.documentElement.dataset.theme ?? 'dark')

watch(theme, t => (document.documentElement.dataset.theme = t), { immediate: true })

// The swatches of `general.accent` (settings catalog), written the way appearance.ts writes the
// user's accent, so every primitive is seen with the run-time accent tokens (none for the
// default, which colors.css holds).
const SWATCHES = ACCENT_SWATCHES
const accent = ref(DEFAULT_ACCENT)
watch(accent, swatch => {
  document.getElementById('kit-accent')?.remove()
  const tokens = accentTokens(swatch)
  if (!tokens) return
  const style = document.createElement('style')
  style.id = 'kit-accent'
  const block = (sel: string, t: Record<string, string>) =>
    `${sel}{${Object.entries(t)
      .map(([k, v]) => `${k}:${v}`)
      .join(';')}}`
  style.textContent = [
    block(':root', tokens.dark),
    block(":root[data-theme='dark']", tokens.dark),
    block(":root[data-theme='black']", tokens.black),
    block(":root[data-theme='light']", tokens.light),
  ].join(' ')
  document.head.appendChild(style)
})

// The page stands in for App.vue: arrows and Enter become nav steps, exactly as App.vue's own
// window listener does in the shell.
window.addEventListener('keydown', e => {
  const nav = keyToNav(e)
  if (!nav) return
  e.preventDefault()
  dispatchNav(nav)
})

// The review board: sections and issues register into it (review.ts, KitIndex.vue).
const board = provideKitBoard()
const FEATURES = [
  { group: KitGroup.Library, component: LibraryGroup },
  { group: KitGroup.Settings, component: SettingsGroup },
  { group: KitGroup.Game, component: GameGroup },
]

const root = ref<HTMLElement | null>(null)
useNavScope(root, { autofocus: true })
</script>

<template>
  <main
    ref="root"
    class="h-full overflow-y-auto bg-legacy-bg font-legacy-sans text-legacy-body text-legacy-ink"
  >
    <div class="flex flex-col gap-legacy-16 p-legacy-16">
      <header class="flex flex-wrap items-center justify-between gap-legacy-16">
        <h1 class="m-legacy-0 text-legacy-title text-legacy-ink">EmuDome · Kit</h1>
        <div class="flex flex-wrap items-center gap-legacy-12">
          <Segmented v-model="accent" aria-label="Accent">
            <SegmentedItem v-for="s in SWATCHES" :key="s" :value="s">{{ s }}</SegmentedItem>
          </Segmented>
          <Segmented v-model="theme" aria-label="Theme">
            <SegmentedItem value="dark">Scuro</SegmentedItem>
            <SegmentedItem value="black">Nero</SegmentedItem>
            <SegmentedItem value="light">Chiaro</SegmentedItem>
          </Segmented>
        </div>
      </header>
      <KitIndex v-model:only-open="board.onlyOpen.value" :sections="board.sections" />
      <h2 class="m-legacy-0 text-legacy-title text-legacy-ink">
        {{ KIT_GROUP_TITLES[KitGroup.Primitives] }}
      </h2>
      <HeadingSection />
      <ButtonSection />
      <ButtonIconSection />
      <TooltipSection />
      <BadgeSection />
      <CardSection />
      <ChipSection />
      <TabsSection />
      <SwitchSection />
      <SegmentedSection />
      <SliderSection />
      <ProgressSection />
      <SelectSection />
      <DateTimeFieldSection />
      <InputSection />
      <DialogSection />
      <ClosingStripSection />
      <EmptyStateSection />
      <SearchFieldSection />
      <CaptureFieldSection />
      <SectionPageSection />
      <RadioGroupSection />
      <PopoverSection />
      <CheckboxSection />
      <DropdownMenuSection />
      <KbdSection />
      <LabelledBlockSection />
      <LinkRowSection />
      <StatTileSection />
      <template v-for="f in FEATURES" :key="f.group">
        <h2 class="m-legacy-0 text-legacy-title text-legacy-ink">
          {{ KIT_GROUP_TITLES[f.group] }}
        </h2>
        <component :is="f.component" />
      </template>
    </div>
  </main>
</template>
