<script setup lang="ts">
// The games search (DS.md §4 «EmptyState», `ed-scan`; schermate a02-015 phone, a02-023 computer
// framed): the stage, the screen's words and its indeterminate Progress.
import { Progress, ProgressForm } from '@/design-system/components/progress'
import { Scan } from '@/design-system/components/scan'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-center gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
</script>

<template>
  <section :class="block">
    <h3 :class="head">Ricerca dei giochi</h3>
    <div :class="row">
      <div :class="ex">
        <Scan title="Ricerca in corso">
          <template #text>Nella cartella <b>Giochi</b></template>
          <Progress
            :form="ProgressForm.Count"
            label="Ricerca dei giochi"
            detail="3 giochi trovati"
          />
        </Scan>
        <span :class="cap">ed-scan (a02-015)</span>
      </div>
      <div :class="ex">
        <Scan class="w-lg" title="Ricerca in corso" framed still>
          <template #text>Nella cartella <b>Giochi</b></template>
          <Progress
            :form="ProgressForm.Count"
            label="Ricerca dei giochi"
            detail="3 giochi trovati"
          />
        </Scan>
        <span :class="cap">ed-scan--framed, is-still (a02-023)</span>
      </div>
      <div :class="ex">
        <Scan still />
        <span :class="cap">solo la scena (primo avvio, a01-122)</span>
      </div>
    </div>
  </section>
</template>
