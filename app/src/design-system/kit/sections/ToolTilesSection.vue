<script setup lang="ts">
// Kit «ToolTiles» (project/components/ToolTiles/preview.html), block by block: Game Boy Advance
// (four), Nintendo DS (three, the lid unavailable with its reason), the phone, TV and TV's low row.
// «A schermo intero» only on the desktop. Fake data; each sample only at its own density. Hover
// cannot be drawn at rest; the focus with `?nav` and `data-nav-focus`.
import { reactive } from 'vue'
import { ArrowDownUp, Camera, Maximize, Laptop, RefreshCw, VolumeX } from '@lucide/vue'
import { QuickMenu, QuickMenuSection } from '@/design-system/components/quick-menu'
import { ToolTile, ToolTiles, ToolTilesColumns } from '@/design-system/components/tool-tiles'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-xl font-mono text-caption text-ink-faint'
const stage = 'relative overflow-hidden rounded-lg p-7'
const scrim = 'absolute inset-0 bg-scrim-game'
const over = 'relative'
const w = (px: number) => ({ width: `${px}px` })
const game = {
  background: 'linear-gradient(135deg, var(--cover-1), var(--cover-3) 55%, var(--cover-2))',
}
const gba = reactive({ mute: true, full: false })
const ds = reactive({ mute: false, full: true, swap: true })
const lid = 'L’emulatore di questo gioco non può chiudere il coperchio.'
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="stage" :style="[game, w(680)]">
          <div :class="scrim" />
          <div :class="over">
            <QuickMenu :style="w(600)">
              <QuickMenuSection v-slot="{ titleId }" title="Strumenti">
                <ToolTiles :columns="ToolTilesColumns.Four" :aria-labelledby="titleId">
                  <ToolTile :icon="Camera" label="Cattura schermata" />
                  <ToolTile
                    :icon="VolumeX"
                    label="Muto"
                    :pressed="gba.mute"
                    @click="gba.mute = !gba.mute"
                  />
                  <ToolTile
                    :icon="Maximize"
                    label="A schermo intero"
                    :pressed="gba.full"
                    @click="gba.full = !gba.full"
                  />
                  <ToolTile :icon="RefreshCw" label="Riavvia il gioco" />
                </ToolTiles>
              </QuickMenuSection>
            </QuickMenu>
          </div>
        </div>
        <span :class="cap">Game Boy Advance: quattro colonne, Muto acceso</span>
      </div>
      <div :class="ex">
        <div :class="stage" :style="[game, w(680)]">
          <div :class="scrim" />
          <div :class="over">
            <QuickMenu :style="w(600)">
              <QuickMenuSection v-slot="{ titleId }" title="Strumenti">
                <ToolTiles :columns="ToolTilesColumns.Three" :aria-labelledby="titleId" :note="lid">
                  <ToolTile :icon="Camera" label="Cattura schermata" />
                  <ToolTile
                    :icon="VolumeX"
                    label="Muto"
                    :pressed="ds.mute"
                    @click="ds.mute = !ds.mute"
                  />
                  <ToolTile
                    :icon="Maximize"
                    label="A schermo intero"
                    :pressed="ds.full"
                    @click="ds.full = !ds.full"
                  />
                  <ToolTile
                    :icon="ArrowDownUp"
                    label="Scambia gli schermi"
                    :pressed="ds.swap"
                    @click="ds.swap = !ds.swap"
                  />
                  <ToolTile :icon="Laptop" label="Chiudi il coperchio" :pressed="false" disabled />
                  <ToolTile :icon="RefreshCw" label="Riavvia il gioco" />
                </ToolTiles>
              </QuickMenuSection>
            </QuickMenu>
          </div>
        </div>
        <span :class="cap"
          >Nintendo DS e 3DS: tre colonne; schermo intero e schermi scambiati accesi, il coperchio
          non disponibile con il perché sotto</span
        >
      </div>
    </div>
  </section>

  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="ex">
      <QuickMenu :style="w(360)">
        <QuickMenuSection v-slot="{ titleId }" title="Strumenti">
          <ToolTiles :columns="ToolTilesColumns.Four" :aria-labelledby="titleId" :note="lid">
            <ToolTile :icon="Camera" label="Cattura schermata" />
            <ToolTile :icon="VolumeX" label="Muto" :pressed="ds.mute" @click="ds.mute = !ds.mute" />
            <ToolTile
              :icon="ArrowDownUp"
              label="Scambia gli schermi"
              :pressed="ds.swap"
              @click="ds.swap = !ds.swap"
            />
            <ToolTile :icon="Laptop" label="Chiudi il coperchio" :pressed="false" disabled />
          </ToolTiles>
        </QuickMenuSection>
      </QuickMenu>
      <span :class="cap"
        >Alti 72; sul telefono «A schermo intero» non c’è e le altre si ricompongono</span
      >
    </div>
  </section>

  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <QuickMenu>
          <QuickMenuSection v-slot="{ titleId }" title="Strumenti">
            <ToolTiles :columns="ToolTilesColumns.Four" :aria-labelledby="titleId" :note="lid">
              <ToolTile :icon="Camera" label="Cattura schermata" data-nav-focus />
              <ToolTile
                :icon="VolumeX"
                label="Muto"
                :pressed="ds.mute"
                @click="ds.mute = !ds.mute"
              />
              <ToolTile
                :icon="ArrowDownUp"
                label="Scambia gli schermi"
                :pressed="ds.swap"
                @click="ds.swap = !ds.swap"
              />
              <ToolTile :icon="Laptop" label="Chiudi il coperchio" :pressed="false" disabled />
            </ToolTiles>
          </QuickMenuSection>
        </QuickMenu>
        <span :class="cap">Alti 120; anello sul tasto col focus</span>
      </div>
      <div :class="ex">
        <QuickMenu>
          <QuickMenuSection v-slot="{ titleId }" title="Strumenti">
            <ToolTiles :columns="ToolTilesColumns.Four" low :aria-labelledby="titleId">
              <ToolTile :icon="Camera" label="Cattura schermata" />
              <ToolTile :icon="VolumeX" label="Muto" pressed data-nav-focus />
              <ToolTile :icon="ArrowDownUp" label="Scambia gli schermi" :pressed="false" />
              <ToolTile :icon="Laptop" label="Chiudi il coperchio" :pressed="false" />
            </ToolTiles>
          </QuickMenuSection>
        </QuickMenu>
        <span :class="cap">Forma bassa: alte 80 invece di 120, icona a sinistra del nome</span>
      </div>
    </div>
  </section>
</template>
