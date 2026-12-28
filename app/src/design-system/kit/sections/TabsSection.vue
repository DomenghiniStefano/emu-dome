<script setup lang="ts">
// Kit «Tabs» (Ridisegno 2 · 03, DS.md «Tabs»: pills on the Segmented's track, `ed-seg--tabs`, and
// `ed-tabrail` from five tabs). Frames a03-000 (phone), a03-002 (desktop). The focus is drawn with
// `data-nav-focus` and `?nav` on the page's URL; the rails scroll for real.
import { Tabs, TabsList, TabsOverflow, TabsTrigger } from '@/design-system/components/tabs'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const phone = 'flex w-sm flex-col overflow-hidden rounded-lg bg-surface px-4 py-3'
const game = ['Salvataggi', 'Trucchi', 'Impostazioni', 'File']
const cloud = ['Giochi', 'Cosa sincronizzare', 'Dispositivi', 'Attività', 'Come funziona']
</script>

<template>
  <section :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Tabs default-value="Salvataggi">
          <TabsList aria-label="Schede del gioco">
            <TabsTrigger v-for="c in game" :key="c" :value="c">{{ c }}</TabsTrigger>
          </TabsList>
        </Tabs>
        <span :class="cap"
          >Fino a 4: binario largo quanto le schede, la scheda aperta col velo</span
        >
      </div>
      <div :class="ex">
        <Tabs default-value="Salvataggi">
          <TabsList aria-label="Schede del gioco">
            <TabsTrigger
              v-for="c in game"
              :key="c"
              :value="c"
              :data-nav-focus="c === 'Impostazioni' ? '' : undefined"
              >{{ c }}</TabsTrigger
            >
          </TabsList>
        </Tabs>
        <span :class="cap">Fuoco su un’altra scheda: anello dentro, testo ink e velo</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row" data-density="touch">
      <div :class="ex">
        <div :class="phone">
          <Tabs default-value="Salvataggi">
            <TabsList aria-label="Schede del gioco">
              <TabsTrigger v-for="c in game" :key="c" :value="c">{{ c }}</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <span :class="cap">ed-seg--block: tutta la larghezza, spazio diviso</span>
      </div>
      <div v-for="current in ['Giochi', 'Attività']" :key="current" :class="ex">
        <div :class="phone">
          <Tabs :default-value="current">
            <TabsList :overflow="TabsOverflow.Scroll" aria-label="Cloud">
              <TabsTrigger v-for="c in cloud" :key="c" :value="c">{{ c }}</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <span :class="cap">{{
          current === 'Giochi'
            ? 'ed-tabrail, all’inizio: sfuma a destra'
            : 'La scheda aperta portata in vista: sfuma dove continua'
        }}</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="ex" data-layout="tv">
      <Tabs default-value="Salvataggi">
        <TabsList aria-label="Schede del gioco">
          <TabsTrigger
            v-for="c in game"
            :key="c"
            :value="c"
            :data-nav-focus="c === 'Trucchi' ? '' : undefined"
            >{{ c }}</TabsTrigger
          >
        </TabsList>
      </Tabs>
      <span :class="cap">Altezza 72, pillole con 24 ai lati</span>
    </div>
  </section>
</template>
