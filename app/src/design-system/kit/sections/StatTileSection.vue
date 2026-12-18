<script setup lang="ts">
// Kit «StatTile» (project/components/StatTile/preview.html), block by block: on the page and inside
// a card.
import { Card } from '@/design-system/components/card'
import { StatTile, StatTiles } from '@/design-system/components/stat-tile'
// Ridisegno 26: the value alone.
import { StatValue } from '@/design-system/components/stat-tile'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const consoles = [
  { value: '42', label: 'Game Boy Advance' },
  { value: '7', label: 'Nintendo DS' },
  { value: '3', label: 'Nintendo 3DS' },
]
</script>

<template>
  <section :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="[ex, 'w-4xl']">
        <StatTiles class="w-full">
          <StatTile v-for="c in consoles" :key="c.label" v-bind="c" />
          <StatTile value="1.234" label="ore di gioco" />
        </StatTiles>
        <span :class="cap">Una griglia che si riempie da sola, almeno 160 a tessera</span>
      </div>
      <div :class="[ex, 'w-sm']">
        <StatTiles class="w-full">
          <StatTile :value="null" label="Nel cloud" />
          <StatTile value="0" label="Conflitti" />
        </StatTiles>
        <span :class="cap">Valore che non si conosce, e zero</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="[ex, 'w-xs']" data-density="touch">
      <StatTiles class="w-full">
        <StatTile v-for="c in consoles.slice(0, 2)" :key="c.label" v-bind="c" />
      </StatTiles>
      <span :class="cap">Due colonne</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="[ex, 'w-6xl']" data-layout="tv">
      <StatTiles class="w-full">
        <StatTile v-for="c in consoles" :key="c.label" v-bind="c" />
      </StatTiles>
      <span :class="cap">Tessere da almeno 280</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Dentro una card</h3>
    <div :class="ex">
      <Card class="w-sm">
        <StatTiles>
          <StatTile value="12" label="salvataggi" />
          <StatTile value="3" label="giochi" />
        </StatTiles>
      </Card>
      <span :class="cap">In una card: velo tonal e raggio del campo</span>
    </div>
  </section>

  <!-- Ridisegno 26: the value alone, leading a card (Spazio's space card). -->
  <section :class="block">
    <h3 :class="head">Il valore da solo</h3>
    <div :class="ex">
      <Card class="w-sm">
        <StatValue>38,4 GB liberi</StatValue>
      </Card>
      <span :class="cap">StatValue: la cifra che apre la card, il resto in righe sue</span>
    </div>
  </section>
</template>
