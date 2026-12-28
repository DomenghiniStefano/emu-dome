<script setup lang="ts">
// Kit «Badge» (project/components/Badge/preview.html): the tones, the count, the console over a
// cover, per density.
import { Badge, BadgeTone } from '@/design-system/components/badge'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const line = 'flex flex-wrap items-center gap-3'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const { Success, Warning, Danger, Cover, Soon } = BadgeTone
</script>

<template>
  <section :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="line"><Badge>Nuovo</Badge><Badge>Solo su questo dispositivo</Badge></div>
        <span :class="cap">Neutro</span>
      </div>
      <div :class="ex">
        <div :class="line">
          <Badge :tone="Soon">Prossimamente</Badge>
        </div>
        <span :class="cap"
          >ed-badge--soon · gradiente che scorre in 9 s, fermo con «Riduci le animazioni»</span
        >
      </div>
      <div :class="ex">
        <div :class="line">
          <Badge :tone="Success">Salvato</Badge><Badge :tone="Warning">In ritardo</Badge
          ><Badge :tone="Danger">Illeggibile</Badge>
        </div>
        <span :class="cap">Stati, sempre con la loro icona</span>
      </div>
      <div :class="ex">
        <div :class="line"><Badge :count="2" /><Badge :count="120" /></div>
        <span :class="cap">Conteggio</span>
      </div>
      <div :class="ex">
        <div class="relative aspect-[2/3] w-24 rounded-sm bg-cover-generated">
          <Badge :tone="Cover" class="absolute top-2 left-2">GBA</Badge>
        </div>
        <span :class="cap">Console sopra una copertina</span>
      </div>
    </div>
  </section>
  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row" data-density="touch">
      <div :class="ex">
        <div :class="line">
          <Badge>Nuovo</Badge><Badge :tone="Warning">In ritardo</Badge><Badge :count="3" />
        </div>
        <span :class="cap">Altezza 24</span>
      </div>
    </div>
  </section>
  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row" data-layout="tv">
      <div :class="ex">
        <div :class="[line, 'gap-4']">
          <Badge>Nuovo</Badge><Badge :tone="Success">Salvato</Badge><Badge :count="5" />
        </div>
        <span :class="cap">Altezza 36</span>
      </div>
    </div>
  </section>
</template>
