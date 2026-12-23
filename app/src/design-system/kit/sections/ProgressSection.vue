<script setup lang="ts">
// Kit «Progress» (project/components/Progress/preview.html), block by block. The sweep with no
// known length moves only with motion allowed; with «reduce motion» the bar stays full and muted.
import { Progress, ProgressOutcome } from '@/design-system/components/progress'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
</script>

<template>
  <section :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Progress
          class="w-xs"
          label="Cerco i giochi in D:/Giochi"
          :value="128"
          :max="412"
          detail="128 di 412"
        />
        <span :class="cap">Avanzamento noto</span>
      </div>
      <div :class="ex">
        <Progress class="w-xs" label="Avvio di Pocket Quest Advance" />
        <span :class="cap">Senza durata nota</span>
      </div>
      <div :class="ex">
        <Progress
          class="w-xs"
          label="Sincronizzazione completata"
          :value="100"
          detail="412 file"
          :outcome="ProgressOutcome.Done"
        />
        <span :class="cap">Completato</span>
      </div>
      <div :class="ex">
        <Progress
          class="w-xs"
          label="Copia interrotta"
          :value="64"
          detail="spazio esaurito"
          :outcome="ProgressOutcome.Stopped"
        />
        <span :class="cap">Interrotto</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="ex" data-density="touch">
      <Progress class="w-xs" label="Cerco i giochi" :value="128" :max="412" detail="128 di 412" />
      <span :class="cap">Sul telefono: testo più grande, barra alta 4</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="ex" data-layout="tv">
      <Progress class="w-4xl" label="Cerco i giochi" :value="128" :max="412" detail="128 di 412" />
      <span :class="cap">Barra alta 8</span>
    </div>
  </section>

  <!-- Ridisegno 26: the bar with no label, a meter under words of its own (Spazio). -->
  <section :class="block">
    <h3 :class="head">Senza etichetta</h3>
    <div :class="ex">
      <p id="kit-meter-words" class="m-0 text-body text-ink">38,4 GB liberi</p>
      <Progress class="w-xs" :value="62" aria-labelledby="kit-meter-words" />
      <span :class="cap">Solo la barra: il nome da aria-labelledby</span>
    </div>
  </section>
</template>
