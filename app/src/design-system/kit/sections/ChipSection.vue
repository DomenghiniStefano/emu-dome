<script setup lang="ts">
// Kit «Chip» (project/components/Chip/preview.html): the library's filters with their counts,
// several on together with focus, unavailable with its reason, per density. The preview still draws
// a «Tutti» chip first: here a plain chip with that word, as drawn (the component has no such kind:
// none on means everything).
// Each sample only at its own density, the one chosen at the top of the page.
import { reactive } from 'vue'
import { Unavailable } from '@/design-system/components/field'
import { Chip, ChipRow } from '@/design-system/components/chip'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const w = (px: number) => ({ width: `${px}px` })

const on = reactive({
  all: true,
  gba: false,
  nds: false,
  n3ds: false,
  png: true,
  bmp: false,
  jpg: false,
})
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <ChipRow>
          <Chip v-model="on.all">Tutti</Chip>
          <Chip v-model="on.gba" :count="42">Game Boy Advance</Chip>
          <Chip v-model="on.nds" :count="7">Nintendo DS</Chip>
          <Chip v-model="on.n3ds" :count="3">Nintendo 3DS</Chip>
        </ChipRow>
        <span :class="cap">Filtri della libreria, con il conteggio</span>
      </div>
      <div :class="ex">
        <ChipRow>
          <Chip v-model="on.png">png</Chip>
          <Chip v-model="on.bmp">bmp</Chip>
          <Chip v-model="on.jpg" data-nav-focus>jpg</Chip>
        </ChipRow>
        <span :class="cap">Più valori accesi insieme; focus</span>
      </div>
      <div :class="ex">
        <Unavailable v-slot="u" reason="Nessun gioco Nintendo 3DS nella libreria.">
          <ChipRow>
            <Chip disabled :aria-describedby="u.reasonId">Nintendo 3DS</Chip>
          </ChipRow>
        </Unavailable>
        <span :class="cap">Non disponibile: aria-disabled, il perché sotto</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex" :style="w(326)">
        <ChipRow>
          <Chip v-model="on.all">Tutti</Chip>
          <Chip v-model="on.gba" :count="42">GBA</Chip>
          <Chip v-model="on.nds" :count="7">DS</Chip>
          <Chip v-model="on.n3ds" :count="3">3DS</Chip>
        </ChipRow>
        <span :class="cap">Altezza 36, area di tocco 48; la fila scorre di lato</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <ChipRow>
          <Chip v-model="on.all">Tutti</Chip>
          <Chip v-model="on.gba" :count="42" data-nav-focus>Game Boy Advance</Chip>
        </ChipRow>
        <span :class="cap">Altezza 56</span>
      </div>
    </div>
  </section>
</template>
