<script setup lang="ts">
// The quick menu's tools (G07 Strumenti): five on a one-screen game, seven on NDS / 3DS (each with its key, G12); on ones
// (Muto, A schermo intero, Scambia) pressed, the ones that cannot be used disabled with the note.
import { useI18n } from '@/i18n/typed'
import ToolTiles from '@/components/quick-menu/ToolTiles.vue'
import KitSection from '@/design-system-legacy/kit/KitSection.vue'
import KitState from '@/design-system-legacy/kit/KitState.vue'
import { KitGroup } from '@/design-system-legacy/kit/review'
import GameStage from './GameStage.vue'
import { TOOLS_DUAL, TOOLS_GBA } from './mock'

const { t } = useI18n()
const HINTS = { shot: 'F12', full: 'F11', keys: 'F10' }
</script>

<template>
  <KitSection title="Tool tiles" :group="KitGroup.Game">
    <KitState label="GBA: five columns, Muto on, keys of the keyboard">
      <GameStage panel>
        <ToolTiles :tools="TOOLS_GBA" :hints="HINTS" note="" />
      </GameStage>
    </KitState>
    <KitState label="NDS / 3DS: four columns, the last tile wide, the lid off with its note">
      <GameStage panel>
        <ToolTiles :tools="TOOLS_DUAL" :hints="HINTS" :note="t('qm.lidUnsupported')" />
      </GameStage>
    </KitState>
  </KitSection>
</template>
