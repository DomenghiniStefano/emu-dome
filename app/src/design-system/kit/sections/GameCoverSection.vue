<script setup lang="ts">
// Kit «GameCover» (project/components/GameCover/preview.html): the three sources of a cover, the
// sizes, the generated cover at 32 · 48 · 112 · 172, a game only on Google Drive, one that cannot be
// reached, the name on an icon's cover, a state badge beside the console's; in TV `--hero` 280 and
// `--hero-compact` 200. Fake games, pictures drawn in code; each sample only at its own density.
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { KitDensity, useKit } from '@/design-system/kit/kitState'
import { GAMES, MARKS, art, pixelIcon } from './gameSamples'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const line = 'flex flex-wrap items-end gap-3'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-xl font-mono text-caption text-ink-faint'
const w = (px: number) => ({ width: `${px}px` })
const [pocket, dual, mountain, , colour, starlight] = GAMES
const sizes = [
  { size: CoverSize.Hero, name: '--hero' },
  { size: CoverSize.Small, name: '--small' },
  { size: CoverSize.Row, name: '--row' },
  { size: CoverSize.List, name: '--list' },
  { size: CoverSize.Thumb, name: '--thumb' },
]
</script>

<template>
  <section :class="block">
    <h3 :class="head">Le tre fonti della copertina</h3>
    <div :class="row">
      <div :class="ex">
        <div :style="w(150)">
          <GameCover :title="pocket!.title" :color="pocket!.color" :console="pocket!.short" />
        </div>
        <span :class="cap">Generata: il colore e il nome del gioco, il badge della console</span>
      </div>
      <div :class="ex">
        <div :style="w(150)">
          <GameCover :title="dual!.title" :color="dual!.color" :src="art('#2c3f73', '#3f6d52')" />
        </div>
        <span :class="cap">L’immagine dell’utente la riempie</span>
      </div>
      <div :class="ex">
        <div :style="w(150)">
          <GameCover :title="mountain!.title" :color="mountain!.color" :icon="pixelIcon" />
        </div>
        <span :class="cap">L’icona della ROM, a pixel interi</span>
      </div>
      <div :class="ex">
        <div :style="w(150)">
          <GameCover :title="pocket!.title" :color="pocket!.color" src="missing.png" />
        </div>
        <span :class="cap">L’immagine non si carica: torna la generata</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Misure ({{ kit.density }})</h3>
    <div :class="line">
      <div v-for="s in sizes" :key="s.name" :class="ex">
        <GameCover
          :title="pocket!.title"
          :color="pocket!.color"
          :console="pocket!.short"
          :size="s.size"
        />
        <span :class="cap">{{ s.name }}</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Copertina generata</h3>
    <div v-for="px in [32, 48, 112, 172]" :key="px" :class="line">
      <div v-for="m in MARKS" :key="m.title" :style="w(px)">
        <GameCover :title="m.title" :color="m.color" console="GBA" />
      </div>
      <span :class="cap">{{ px }} px</span>
    </div>
    <span :class="cap"
      >4:5, campo del colore del gioco a luce fissa. Da 80 px il nome e il badge della console; da
      45 a 79 px l’iniziale in Geist Pixel a cella intera; niente segno sotto.</span
    >
  </section>

  <section :class="block">
    <h3 :class="head">Stati</h3>
    <div :class="row">
      <div :class="ex">
        <div :style="w(150)">
          <GameCover :title="starlight!.title" :color="starlight!.color" remote />
        </div>
        <span :class="cap">Solo su Google Drive (is-remote)</span>
      </div>
      <div :class="ex">
        <div :style="w(150)">
          <GameCover :title="colour!.title" :color="colour!.color" missing />
        </div>
        <span :class="cap">Non raggiungibile (is-missing; nel Chiaro grigia)</span>
      </div>
      <div :class="ex">
        <div :style="w(150)">
          <GameCover :title="mountain!.title" :color="mountain!.color" :icon="pixelIcon" named />
        </div>
        <span :class="cap">Il nome sull’icona, dove non è accanto</span>
      </div>
      <div :class="ex">
        <div :style="w(150)">
          <GameCover :title="dual!.title" :color="dual!.color" :console="dual!.short">
            <template #badges><Badge :tone="BadgeTone.Cover">Nuovo</Badge></template>
          </GameCover>
        </div>
        <span :class="cap">Un Badge di stato, sul vetro</span>
      </div>
    </div>
  </section>

  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">--hero e --hero-compact in TV</h3>
    <div :class="row">
      <div :class="ex">
        <GameCover :title="MARKS[0]!.title" :color="MARKS[0]!.color" :size="CoverSize.Hero" />
        <span :class="cap">--hero · 280 (scheda del gioco)</span>
      </div>
      <div :class="ex">
        <GameCover
          :title="MARKS[1]!.title"
          :color="MARKS[1]!.color"
          :size="CoverSize.HeroCompact"
        />
        <span :class="cap">--hero-compact · 200 (testata della Libreria)</span>
      </div>
    </div>
  </section>
</template>
