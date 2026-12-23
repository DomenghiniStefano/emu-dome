<script setup lang="ts">
// The frame of a feature sample (kit/features/): the AppShell at the page's density, at the size of
// its window (desktop 1100 × 640, the phone 360 × 740 or 780 × 360 on its side, TV 1392 × 783 drawn
// at 1920 × 1080), with the sections' Navigation, the search and the bell, the TV's button bar.
// The haze takes the colours of the game in front (fake data). Not a component: the Kit page's.
import { Bell, Cloud, Library, Save, Search, Settings } from '@lucide/vue'
import { computed } from 'vue'
import { AppShell } from '@/design-system/components/app-shell'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { ButtonBar, ButtonHint } from '@/design-system/components/buttonbar'
import { InputTrigger } from '@/design-system/components/input'
import { Kbd, KbdRow, KbdShape } from '@/design-system/components/kbd'
import { Navigation, type NavigationItem } from '@/design-system/components/navigation'
import { KitDensity, upright, useKit } from '@/design-system/kit/kitState'

const props = defineProps<{ current: string; title: string; colors: string[] }>()

const kit = useKit()
const items: NavigationItem[] = [
  { id: 'library', label: 'Libreria', icon: Library },
  { id: 'saves', label: 'Salvataggi', icon: Save },
  { id: 'cloud', label: 'Cloud', icon: Cloud },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]
const size = computed(() =>
  kit.density === KitDensity.Tv
    ? [1392, 783]
    : kit.density === KitDensity.Touch
      ? upright(kit)
        ? [360, 740]
        : [780, 360]
      : [1100, 640],
)
const style = computed(() => ({
  width: `${size.value[0]}px`,
  height: `${size.value[1]}px`,
  '--cover-1': props.colors[0],
  '--cover-2': props.colors[1],
  '--cover-3': props.colors[2],
}))
const desk = computed(() => kit.density === KitDensity.Desktop)
const tv = computed(() => kit.density === KitDensity.Tv)
const rail = computed(() => kit.density === KitDensity.Touch && !upright(kit))
const go = () => {}
</script>

<template>
  <div class="flex overflow-hidden rounded-lg border border-outline-variant" :style>
    <AppShell
      :title="tv ? undefined : title"
      :rail
      :device="tv ? 'GamePad Ultra 2C' : undefined"
      class="flex-1"
    >
      <template #nav>
        <Navigation
          :items
          :current
          label="Sezioni"
          :keys="tv ? { prev: 'L', next: 'R' } : undefined"
        />
      </template>
      <template v-if="!tv" #bar>
        <InputTrigger v-if="desk" placeholder="Cerca giochi, azioni e impostazioni" @click="go"
          ><KbdRow><Kbd>Ctrl</Kbd><Kbd>K</Kbd></KbdRow></InputTrigger
        >
        <slot name="bar" />
        <Button
          v-if="!desk"
          :emphasis="ButtonEmphasis.Low"
          :icon="Search"
          label="Cerca"
          @click="go"
        />
      </template>
      <template v-if="!tv" #end>
        <Button
          :emphasis="ButtonEmphasis.Low"
          :icon="Bell"
          label="Notifiche"
          :count="2"
          @click="go"
        />
      </template>
      <slot />
      <template v-if="tv" #hints>
        <ButtonBar label="Tasti">
          <ButtonHint><Kbd :shape="KbdShape.Face">A</Kbd><span>Scegli</span></ButtonHint>
          <ButtonHint><Kbd :shape="KbdShape.Face">Y</Kbd><span>Cerca</span></ButtonHint>
        </ButtonBar>
      </template>
    </AppShell>
  </div>
</template>
