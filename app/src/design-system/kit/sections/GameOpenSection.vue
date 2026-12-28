<script setup lang="ts">
// The game's opening and closing (DS.md §4 «GameOpen e chiusura del gioco»; schermate a04-000,
// a04-001 is-p25, a04-035 is-ready; a04-015 … a04-024 the closing). One scene moves; the others
// are still, as a screen would have them.
import { ref } from 'vue'
import { RotateCcw } from '@lucide/vue'
import { Button } from '@/design-system/components/button'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { CloseState, GameClose, GameOpen, OpenState } from '@/design-system/components/game-open'
import { Progress } from '@/design-system/components/progress'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-center gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const stage = 'relative aspect-[4/3] w-lg overflow-hidden rounded-lg'
const colours = { '--cover-1': '#2f5d8a', '--cover-2': '#3d4a8c', '--cover-3': '#2c6e78' }
const game = { title: 'Pocket Quest Advance', color: '#2f5d8a', console: 'GBA' }

const states = Object.values(OpenState)
const live = ref<OpenState>(OpenState.Start)
const run = ref(0)
const dived = ref(false)
function replay() {
  live.value = OpenState.Start
  dived.value = false
  run.value++
}
</script>

<template>
  <section :class="block">
    <h3 :class="head">Apertura del gioco</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="stage">
          <GameOpen
            :key="run"
            :style="colours"
            :title="game.title"
            console-name="Game Boy Advance"
            :state="live"
            @dived="dived = true"
          >
            <template #cover><GameCover v-bind="game" :size="CoverSize.Hero" /></template>
            <Progress label="Avvio in corso" />
          </GameOpen>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button v-for="s in states" :key="s" @click="live = s">{{ s }}</Button>
          <Button :icon="RotateCcw" @click="replay">Da capo</Button>
        </div>
        <span :class="cap">is-ready solo dopo 2,1 s · tuffo finito: {{ dived }}</span>
      </div>
      <div v-for="s in [OpenState.P25, OpenState.P100]" :key="s" :class="ex">
        <div :class="stage">
          <GameOpen
            :style="colours"
            :title="game.title"
            console-name="Game Boy Advance"
            :state="s"
            still
          >
            <template #cover><GameCover v-bind="game" :size="CoverSize.Hero" /></template>
            <Progress label="Scaricamento dei salvataggi" />
          </GameOpen>
        </div>
        <span :class="cap">is-{{ s }}, ferma</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Chiusura del gioco</h3>
    <div :class="row">
      <div v-for="s in Object.values(CloseState)" :key="s" :class="ex" :style="colours">
        <GameClose :state="s" still />
        <span :class="cap">is-{{ s }}, ferma</span>
      </div>
    </div>
  </section>
</template>
