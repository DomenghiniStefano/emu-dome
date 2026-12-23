<script setup lang="ts">
// Kit «Tabs» (project/components/Tabs/preview.html), block by block. The focus is drawn with
// `data-nav-focus` and `?nav` on the page's URL; the scrolling rows scroll for real.
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { Tabs, TabsList, TabsOverflow, TabsTrigger } from '@/design-system/components/tabs'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const phone = 'w-sm overflow-hidden rounded-lg bg-surface px-4 py-3'
const controls = ['Panoramica', 'Rimappa', 'Stick e grilletti']
const cloud = ['Giochi', 'Cosa sincronizzare', 'Dispositivi', 'Attività', 'Come funziona']
</script>

<template>
  <section :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Tabs default-value="Panoramica">
          <TabsList>
            <TabsTrigger v-for="c in controls" :key="c" :value="c">{{ c }}</TabsTrigger>
          </TabsList>
        </Tabs>
        <span :class="cap">La scheda corrente: testo ink e segno ambra</span>
      </div>
      <div :class="ex">
        <Tabs default-value="Impostazioni">
          <TabsList>
            <TabsTrigger value="Salvataggi">Salvataggi</TabsTrigger>
            <TabsTrigger value="Impostazioni">Impostazioni</TabsTrigger>
            <TabsTrigger value="File" data-nav-focus>File</TabsTrigger>
          </TabsList>
        </Tabs>
        <span :class="cap">Focus su un’altra scheda</span>
      </div>
      <div :class="ex">
        <Tabs default-value="Tutti">
          <TabsList>
            <TabsTrigger value="Tutti">Tutti</TabsTrigger>
            <TabsTrigger value="Conflitti"
              >Conflitti <Badge :tone="BadgeTone.Count">2</Badge></TabsTrigger
            >
            <TabsTrigger value="Nel cloud">Nel cloud</TabsTrigger>
          </TabsList>
        </Tabs>
        <span :class="cap">Con un conteggio</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row" data-density="touch">
      <div :class="ex">
        <div :class="phone">
          <Tabs default-value="Rimappa">
            <TabsList :overflow="TabsOverflow.Scroll">
              <TabsTrigger v-for="c in [...controls, 'Scorciatoie']" :key="c" :value="c">{{
                c
              }}</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <span :class="cap">Controller e tastiera: altezza 56, le schede scorrono di lato</span>
      </div>
      <div :class="ex">
        <div :class="phone">
          <Tabs default-value="Salvataggi">
            <TabsList aria-label="Pocket Quest Advance">
              <TabsTrigger
                v-for="c in ['Salvataggi', 'Impostazioni', 'File']"
                :key="c"
                :value="c"
                >{{ c }}</TabsTrigger
              >
            </TabsList>
          </Tabs>
        </div>
        <span :class="cap">La scheda del gioco: tre schede, entrano in 360 senza scorrere</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="ex" data-layout="tv">
      <Tabs default-value="Panoramica">
        <TabsList>
          <TabsTrigger
            v-for="c in controls"
            :key="c"
            :value="c"
            :data-nav-focus="c === 'Rimappa' ? '' : undefined"
            >{{ c }}</TabsTrigger
          >
        </TabsList>
      </Tabs>
      <span :class="cap">Altezza 80</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Tabs che scorrono sul telefono · data-density="touch"</h3>
    <div :class="row" data-density="touch">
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
            ? 'All’inizio: sfuma a destra'
            : 'La scheda corrente portata in vista: sfuma ai bordi dove continua'
        }}</span>
      </div>
    </div>
  </section>
</template>
