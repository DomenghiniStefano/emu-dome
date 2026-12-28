<script setup lang="ts">
// Kit «GameHud» (project/components/GameHud/preview.html): the indicators over a game (speed and
// frames per second, paused) and, on the desktop, the quick menu's hint. The game is a coloured
// rectangle standing in for its picture. Each sample only at its own density.
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { GameHud, MenuButton } from '@/design-system/components/game-hud'
import { Kbd } from '@/design-system/components/kbd'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
// The game's picture: a stand-in with the cover's colours.
const game = 'relative overflow-hidden rounded-sm bg-game-card'
const size = (w: number, h: number) => ({ width: `${w}px`, height: `${h}px` })
// The phone's window around the game, and where the game sits in it.
const screen = 'relative overflow-hidden rounded-sm bg-letterbox'
const phoneGame = { left: '0px', top: '200px', width: '360px', height: '240px' }
</script>

<template>
  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="game" :style="size(720, 405)">
          <GameHud speed="4×" fps="59,7 FPS" :hint="['Esc', 'Home']" />
          <MenuButton shortcut="Esc" @open="() => {}" />
        </div>
        <span :class="cap"
          >Indicatori in alto a sinistra del gioco, Badge sopra la copertina; il suggerimento del
          menu rapido in alto al centro, alla stessa altezza: uno Snackbar sul gioco</span
        >
      </div>
      <div :class="ex">
        <div :class="game" :style="size(360, 203)">
          <GameHud paused />
        </div>
        <span :class="cap">In pausa</span>
      </div>
      <div :class="ex">
        <div :class="game" :style="size(360, 203)">
          <GameHud>
            <Badge :tone="BadgeTone.Cover">41 FPS su 60</Badge>
          </GameHud>
        </div>
        <span :class="cap"
          >Indicatori della schermata nello slot (E12: il gioco non va a velocità piena), annunciati
          con velocità e pausa</span
        >
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Touch" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="ex">
      <div :class="screen" :style="size(360, 640)">
        <div :class="[game, 'absolute']" :style="phoneGame"></div>
        <GameHud speed="4×" fps="59,7 FPS" :hint="['Home']" :game="phoneGame" />
      </div>
      <span :class="cap"
        >Indicatori ancorati al rettangolo del gioco (`game`), il suggerimento in alto nella
        finestra; solo con un controller («Home») o una tastiera («Esc»): senza, il tasto del menu
        rapido è già sullo schermo</span
      >
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Tv" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="ex">
      <div :class="game" :style="size(1280, 720)">
        <GameHud speed="4×" fps="59,7 FPS" />
        <MenuButton tv>
          <template #key><Kbd>Home</Kbd></template>
        </MenuButton>
      </div>
      <span :class="cap">Badge alla misura TV, a 48 dal bordo dell’immagine</span>
    </div>
  </section>
</template>
