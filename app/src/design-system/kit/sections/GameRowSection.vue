<script setup lang="ts">
// Kit «GameRow» (project/components/GameRow/preview.html): the phone's Library list (edge to edge,
// «Gioca» a Low icon, «Riprendi» on the game played last, a folder not reachable, a game only on Google Drive) and the Saves' column on
// the desktop, the phone and TV (the open game «where you are», «Messo da parte», the console in
// «Scegli il gioco», `pick`: no chevron, the phone's check). Fake games; each sample only at its own density; the Library list is the
// phone's, the other densities show it as any list of games.
import { ref } from 'vue'
import { GameMissing } from '@/design-system/components/game-cover'
import { GameRow, GameRowKind } from '@/design-system/components/game-row'
import { List, ListShape } from '@/design-system/components/list'
import { KitDensity, useKit } from '@/design-system/kit/kitState'
import { GAMES } from './gameSamples'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-xl font-mono text-caption text-ink-faint'
const w = (px: number) => ({ width: `${px}px` })
const [pocket, dual, mountain, pixel, colour, starlight] = GAMES
const open = ref(pocket!.title)
const picked = ref(dual!.title)
const last = ref('—')
const { Saves } = GameRowKind
</script>

<template>
  <section :class="block">
    <h3 :class="head">
      {{ is(KitDensity.Touch) ? 'Libreria · Telefono' : 'Un elenco di giochi' }}
    </h3>
    <div :class="ex">
      <div :style="w(is(KitDensity.Touch) ? 360 : is(KitDensity.Tv) ? 900 : 480)">
        <List :shape="is(KitDensity.Touch) ? ListShape.Flush : ListShape.Grouped">
          <GameRow
            :title="pocket!.title"
            :color="pocket!.color"
            :console="pocket!.short"
            meta="14 h · oggi"
            resume
            @open="last = 'Apri: Pocket Quest Advance'"
            @play="last = 'Riprendi: Pocket Quest Advance'"
          />
          <GameRow
            :title="dual!.title"
            :color="dual!.color"
            :console="dual!.short"
            meta="40 h · 7 dic"
            :versions="3"
            @open="last = 'Apri: Dual Screen Tales'"
            @play="last = 'Gioca: Dual Screen Tales'"
          />
          <GameRow
            :title="pixel!.title"
            :color="pixel!.color"
            :console="pixel!.short"
            meta="Mai giocato"
            @open="last = 'Apri: Captain Pixel'"
            @play="last = 'Gioca: Captain Pixel'"
          />
          <GameRow
            :title="colour!.title"
            :color="colour!.color"
            :console="colour!.short"
            meta="25 min · 14 ott"
            :missing="GameMissing.Folder"
            @open="last = 'Apri: Colour Runner DX'"
          />
          <GameRow
            :title="starlight!.title"
            :color="starlight!.color"
            remote="1,8 GB"
            @open="last = 'Apri: Starlight Harbor'"
          />
        </List>
      </div>
      <span :class="cap">Ultima azione: {{ last }}</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Nei Salvataggi</h3>
    <div :class="row">
      <div :class="ex">
        <div :style="w(is(KitDensity.Touch) ? 360 : is(KitDensity.Tv) ? 640 : 360)">
          <List :shape="is(KitDensity.Touch) ? ListShape.Flush : ListShape.Grouped">
            <GameRow
              v-for="g in [pocket!, mountain!, colour!]"
              :key="g.title"
              :kind="Saves"
              :title="g.title"
              :color="g.color"
              :meta="g === pocket ? 'Gioco + 3 rapidi · 2,4 MB' : 'Gioco · 32 kB'"
              :set-aside="g === colour"
              :current="!is(KitDensity.Touch) && open === g.title"
              @open="open = g.title"
            />
          </List>
        </div>
        <span :class="cap">{{
          is(KitDensity.Touch)
            ? 'Sul telefono la riga apre una pagina: la freccia, e nessuna riga è «dove sei»'
            : 'Il gioco aperto è «dove sei», col segno della Navigation; «Messo da parte» quando il salvataggio del gioco non si leggeva'
        }}</span>
      </div>
      <div v-if="!is(KitDensity.Tv)" :class="ex">
        <div :style="w(360)">
          <List>
            <GameRow
              v-for="g in [colour!, dual!, pocket!]"
              :key="g.title"
              :kind="Saves"
              :title="g.title"
              :color="g.color"
              :meta="g.console"
              pick
              :current="picked === g.title"
              @open="picked = g.title"
            />
          </List>
        </div>
        <span :class="cap">{{
          is(KitDensity.Touch)
            ? '«Scegli il gioco» (pick): una scelta, non una pagina: niente freccia, la spunta sul gioco scelto'
            : 'Nella finestra «Scegli il gioco» (pick): sotto il nome, la console; il gioco scelto è «dove sei»'
        }}</span>
      </div>
    </div>
  </section>
</template>
