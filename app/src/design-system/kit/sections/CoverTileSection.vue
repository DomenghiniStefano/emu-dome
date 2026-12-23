<script setup lang="ts">
// Kit «CoverTile» (project/components/CoverTile/preview.html): the Library's grid on the desktop
// (the actions show under the pointer or with the focus in the tile: not drawable at rest, move to a
// tile), the phone's compact grid, TV (A opens, X resumes or plays; Start opens the Menu once the
// screen wires it, card 15). The states: never played, a save to resume,
// three versions, a folder not reachable, only on Google Drive. Fake games; each sample only at its
// own density. What a tile does is written under the grid.
import { ref } from 'vue'
import { EyeOff, Image, Star } from '@lucide/vue'
import { CoverTile, CoverTiles } from '@/design-system/components/cover-tile'
import { GameMissing } from '@/design-system/components/game-cover'
import { MenuItem } from '@/design-system/components/menu'
import { KitDensity, useKit } from '@/design-system/kit/kitState'
import { GAMES, art } from './gameSamples'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-xl font-mono text-caption text-ink-faint'
const w = (px: number) => ({ width: `${px}px` })
const [pocket, dual, mountain, pixel, colour, starlight] = GAMES
const last = ref('—')
// Called from the template's inline handlers (`@select="did('…')"`), so it sets, not returns a setter.
const did = (what: string) => (last.value = what)
</script>

<template>
  <section :class="block">
    <h3 :class="head">
      {{ is(KitDensity.Desktop) ? 'Scrivania' : is(KitDensity.Touch) ? 'Telefono' : 'TV' }}
    </h3>
    <div :class="ex">
      <div :style="w(is(KitDensity.Touch) ? 328 : is(KitDensity.Tv) ? 840 : 820)">
        <CoverTiles>
          <CoverTile
            :title="pocket!.title"
            :color="pocket!.color"
            :console="pocket!.short"
            meta="14 h · oggi"
            resume
            @open="last = 'Apri: Pocket Quest Advance'"
            @play="last = 'Riprendi: Pocket Quest Advance'"
          >
            <template #menu>
              <MenuItem :icon="Image" @select="did('Scegli la copertina')"
                >Scegli la copertina…</MenuItem
              >
              <MenuItem :icon="Star" @select="did('Preferiti')">Aggiungi ai preferiti</MenuItem>
              <MenuItem :icon="EyeOff" @select="did('Nascondi')">Nascondi dalla libreria</MenuItem>
            </template>
          </CoverTile>
          <CoverTile
            :title="dual!.title"
            :color="dual!.color"
            :src="art('#2c3f73', '#5b3c6b')"
            :console="dual!.short"
            meta="40 h · 7 dic"
            @open="last = 'Apri: Dual Screen Tales'"
            @play="last = 'Gioca: Dual Screen Tales'"
          />
          <CoverTile
            :title="mountain!.title"
            :color="mountain!.color"
            :console="mountain!.short"
            meta="3 h · 3 dic"
            :versions="3"
            @open="last = 'Apri: Mountain Ranger 3D'"
            @play="last = 'Gioca: Mountain Ranger 3D'"
          />
          <CoverTile
            :title="pixel!.title"
            :color="pixel!.color"
            :console="pixel!.short"
            meta="Mai giocato"
            @open="last = 'Apri: Captain Pixel'"
            @play="last = 'Gioca: Captain Pixel'"
          />
          <CoverTile
            :title="colour!.title"
            :color="colour!.color"
            :console="colour!.short"
            meta="25 min · 14 ott"
            :missing="GameMissing.Folder"
            @open="last = 'Apri: Colour Runner DX'"
          />
          <CoverTile
            :title="starlight!.title"
            :color="starlight!.color"
            remote="1,8 GB"
            @open="last = 'Apri: Starlight Harbor'"
          />
        </CoverTiles>
      </div>
      <span :class="cap">Ultima azione: {{ last }}</span>
    </div>
  </section>
</template>
