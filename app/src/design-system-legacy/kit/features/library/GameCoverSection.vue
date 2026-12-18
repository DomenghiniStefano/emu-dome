<script setup lang="ts">
// GameCover (cover/GameCover.vue): what each cover kind shows, at the sizes the screens use.
import GameCover from '@/components/cover/GameCover.vue'
import { CoverSize } from '@/components/cover/variants'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'
import { KitGroup } from '@/design-system-legacy/kit/review'
import { GB_LONG, GBA, GBC_MISSING, N3DS_USER, NDS_ICON } from './mock'

const BROKEN = { ...N3DS_USER, coverUrl: 'emu://cover/broken.jpg' }
</script>

<template>
  <KitSection title="Game cover" :group="KitGroup.Library">
    <KitState label="Fill · generated (GBA)">
      <div class="w-legacy-capsule-medium"><GameCover :game="GBA" /></div>
    </KitState>
    <KitState label="Fill · ROM icon (DS)">
      <div class="w-legacy-capsule-medium"><GameCover :game="NDS_ICON" /></div>
    </KitState>
    <KitState label="Fill · the user's image (3DS)">
      <div class="w-legacy-capsule-medium"><GameCover :game="N3DS_USER" /></div>
    </KitState>
    <KitState label="Fill · user image that fails: generated">
      <div class="w-legacy-capsule-medium"><GameCover :game="BROKEN" /></div>
    </KitState>
    <KitState label="Fill · long title (GB)">
      <div class="w-legacy-capsule-medium"><GameCover :game="GB_LONG" /></div>
    </KitState>
    <KitState label="Fill · missing (only on Drive)">
      <div class="w-legacy-capsule-medium"><GameCover :game="GBC_MISSING" missing /></div>
    </KitState>
    <KitState label="Hero · Small · Row · Thumb">
      <div class="flex items-end gap-legacy-12">
        <GameCover :game="NDS_ICON" :size="CoverSize.Hero" />
        <GameCover :game="GB_LONG" :size="CoverSize.Small" />
        <GameCover :game="GBA" :size="CoverSize.Row" :title="false" />
        <GameCover :game="NDS_ICON" :size="CoverSize.Thumb" :title="false" />
      </div>
    </KitState>
  </KitSection>
</template>
