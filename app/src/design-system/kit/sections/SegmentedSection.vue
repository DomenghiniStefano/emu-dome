<script setup lang="ts">
// Kit «Segmented» (project/components/Segmented/preview.html): a few short options, focus on an
// option not chosen and on the chosen one (the ring around the group), icons alone, an option not
// available with its reason, per density.
// Each sample only at its own density, the one chosen at the top of the page.
import { reactive } from 'vue'
import { LayoutGrid, List } from '@lucide/vue'
import { Unavailable } from '@/design-system/components/field'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const w = (px: number) => ({ width: `${px}px` })

const v = reactive({
  speed: 'normal',
  fit: 'integer',
  fit2: 'integer',
  view: 'list',
  latency: 'low',
  phone: 'normal',
  tv: 'normal',
  notices: 'all',
})
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Segmented v-model="v.speed" label="Velocità">
          <SegmentedItem value="normal">Normale</SegmentedItem>
          <SegmentedItem value="fast">Veloce</SegmentedItem>
          <SegmentedItem value="slow">Lento</SegmentedItem>
        </Segmented>
        <span :class="cap">Una tra poche opzioni brevi</span>
      </div>
      <div :class="ex">
        <Segmented v-model="v.fit" label="Dimensione dell’immagine">
          <SegmentedItem value="fit">Adatta</SegmentedItem>
          <SegmentedItem value="integer">Pixel interi</SegmentedItem>
          <SegmentedItem value="fill" data-nav-focus>Riempi</SegmentedItem>
        </Segmented>
        <span :class="cap">Focus su un’opzione non scelta</span>
      </div>
      <div :class="ex">
        <Segmented v-model="v.fit2" label="Dimensione dell’immagine">
          <SegmentedItem value="fit">Adatta</SegmentedItem>
          <SegmentedItem value="integer" data-nav-focus>Pixel interi</SegmentedItem>
          <SegmentedItem value="fill">Riempi</SegmentedItem>
        </Segmented>
        <span :class="cap">Focus sull’opzione scelta: anello attorno al gruppo</span>
      </div>
      <!-- Ridisegno 2 · 03: the whole width with counts (`ed-seg__count`, the notices' popover). -->
      <div :class="ex" :style="w(400)">
        <Segmented v-model="v.notices" label="Notifiche" block>
          <SegmentedItem value="all">Tutte</SegmentedItem>
          <SegmentedItem value="todo" :count="1">Da fare</SegmentedItem>
          <SegmentedItem value="unread" :count="2">Non lette</SegmentedItem>
        </Segmented>
        <span :class="cap">A tutta larghezza, con i conteggi</span>
      </div>
      <div :class="ex">
        <Segmented v-model="v.view" label="Vista della libreria">
          <SegmentedItem value="list" :icon="List" label="Lista" />
          <SegmentedItem value="grid" :icon="LayoutGrid" label="Griglia" />
        </Segmented>
        <span :class="cap">Solo icone (nome nel tooltip)</span>
      </div>
      <div :class="ex">
        <Unavailable v-slot="u" reason="Con i giochi Nintendo DS la latenza «Sicura» non c’è.">
          <Segmented v-model="v.latency" label="Latenza dell’audio" :aria-describedby="u.reasonId">
            <SegmentedItem value="low">Bassa</SegmentedItem>
            <SegmentedItem value="balanced">Bilanciata</SegmentedItem>
            <SegmentedItem value="safe" disabled :aria-describedby="u.reasonId"
              >Sicura</SegmentedItem
            >
          </Segmented>
        </Unavailable>
        <span :class="cap"
          >Un’opzione non disponibile: aria-disabled, il perché sotto il gruppo</span
        >
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex" :style="w(326)">
        <Segmented v-model="v.phone" label="Velocità" block>
          <SegmentedItem value="normal">Normale</SegmentedItem>
          <SegmentedItem value="fast">Veloce</SegmentedItem>
          <SegmentedItem value="slow">Lento</SegmentedItem>
        </Segmented>
        <span :class="cap">A tutta larghezza, altezza 48</span>
      </div>
      <div :class="ex" :style="w(328)">
        <Segmented v-model="v.notices" label="Notifiche" block fit>
          <SegmentedItem value="all" :count="12">Tutte</SegmentedItem>
          <SegmentedItem value="todo" :count="0">Da fare</SegmentedItem>
          <SegmentedItem value="unread" :count="0">Non lette</SegmentedItem>
        </Segmented>
        <span :class="cap">fit: ogni opzione larga quanto le parole, lo stesso spazio ai lati</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <Segmented v-model="v.tv" label="Velocità">
          <SegmentedItem value="normal">Normale</SegmentedItem>
          <SegmentedItem value="fast" data-nav-focus>Veloce</SegmentedItem>
          <SegmentedItem value="slow">Lento</SegmentedItem>
        </Segmented>
        <span :class="cap">Altezza 64</span>
      </div>
    </div>
  </section>
</template>
