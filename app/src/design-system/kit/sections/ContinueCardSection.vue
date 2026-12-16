<script setup lang="ts">
// Kit «ContinueCard» (project/components/ContinueCard/preview.html): «Continua a giocare» over the
// haze on the desktop (the scene + list: «Riprendi» High on the first card only; a folder not
// reachable), a game with only its game save, one with nothing saved; the phone's row that scrolls;
// TV's four columns, no button (A resumes). Fake games, the last moments drawn in code; each sample
// only at its own density.
import { ref } from 'vue'
import { ContinueCard, ContinueCards } from '@/design-system/components/continue-card'
import { GameMissing } from '@/design-system/components/game-cover'
import { KitDensity, useKit } from '@/design-system/kit/kitState'
import { GAMES, art } from './gameSamples'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-xl font-mono text-caption text-ink-faint'
const scene = 'relative isolate overflow-hidden rounded-lg bg-bg p-6'
const haze = 'absolute inset-0 haze'
const inner = 'relative'
const phone = 'w-90 overflow-hidden rounded-lg border border-outline-variant bg-surface py-4 pl-4'
const w = (px: number) => ({ width: `${px}px` })
const hazeColours = { '--cover-1': '#2f5d8a', '--cover-2': '#5b3c6b', '--cover-3': '#2c6e78' }
const [pocket, dual, , pixel, colour] = GAMES
const shot = art('#2c3f73', '#3f6d52', 240, 160)
const shotDual = art('#4a2c5b', '#2f5a6b', 240, 160)
const last = ref('—')
</script>

<template>
  <section v-if="!is(KitDensity.Touch)" :class="block">
    <h3 :class="head">
      {{ is(KitDensity.Tv) ? 'TV' : 'Scrivania · nella Scena, sopra la nebbia' }}
    </h3>
    <div :class="ex">
      <div :class="scene" :style="hazeColours">
        <span :class="haze" aria-hidden="true" />
        <div :class="inner" :style="w(is(KitDensity.Tv) ? 1200 : 1040)">
          <ContinueCards>
            <ContinueCard
              :title="pocket!.title"
              :color="pocket!.color"
              :shot
              :meta="`${pocket!.short} · 14 h · oggi`"
              from="Automatico"
              lead
              @open="last = 'Apri: Pocket Quest Advance'"
              @play="last = 'Riprendi: Pocket Quest Advance'"
            />
            <ContinueCard
              :title="dual!.title"
              :color="dual!.color"
              :shot="shotDual"
              :meta="`${dual!.short} · 40 h · 7 dic`"
              from="Slot 3"
              @open="last = 'Apri: Dual Screen Tales'"
              @play="last = 'Riprendi: Dual Screen Tales'"
            />
            <ContinueCard
              :title="colour!.title"
              :color="colour!.color"
              :shot
              :meta="`${colour!.short} · 25 min · 14 ott`"
              from="Automatico"
              :missing="GameMissing.Folder"
              @open="last = 'Apri: Colour Runner DX'"
            />
          </ContinueCards>
        </div>
      </div>
      <span :class="cap">Ultima azione: {{ last }}</span>
    </div>
  </section>

  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Da solo</h3>
    <div :class="row">
      <div :class="ex">
        <ContinueCards :style="w(340)">
          <ContinueCard
            :title="pocket!.title"
            :color="pocket!.color"
            :meta="`${pocket!.short} · 14 h · oggi`"
            from="Salvataggio del gioco"
          />
        </ContinueCards>
        <span :class="cap">Solo il salvataggio del gioco: nessuna immagine</span>
      </div>
      <div :class="ex">
        <ContinueCards :style="w(340)">
          <ContinueCard
            :title="pixel!.title"
            :color="pixel!.color"
            :meta="`${pixel!.short} · 10 min · oggi`"
          />
        </ContinueCards>
        <span :class="cap">Niente salvato: «Gioca», nome su due righe</span>
      </div>
    </div>
  </section>

  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono</h3>
    <div :class="ex">
      <div :class="phone">
        <ContinueCards>
          <ContinueCard
            :title="pocket!.title"
            :color="pocket!.color"
            :shot
            :meta="`${pocket!.short} · 14 h · oggi`"
            from="Automatico"
            lead
          />
          <ContinueCard
            :title="dual!.title"
            :color="dual!.color"
            :shot="shotDual"
            :meta="`${dual!.short} · 40 h · 7 dic`"
            from="Slot 3"
          />
        </ContinueCards>
      </div>
      <span :class="cap"
        >Niente nebbia: card opache (surface), in una fila che scorre di lato e si ferma su ogni
        card</span
      >
    </div>
  </section>
</template>
