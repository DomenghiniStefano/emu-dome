<script setup lang="ts">
// EmuDome's mark, «Domì spento» (brand/, Trello #503): the large one with its glow (not square: its
// margin belongs to the glow) and the versions redrawn on the pixel grid for 40, 32, 24, 20 and
// 16 px, each shown at its own size. Domì waking up from it is the splash (Onboarding).
import large from '@/design-system/brand/emudome-mark.svg'
import mark16 from '@/design-system/brand/emudome-mark-16.svg'
import mark20 from '@/design-system/brand/emudome-mark-20.svg'
import mark24 from '@/design-system/brand/emudome-mark-24.svg'
import mark32 from '@/design-system/brand/emudome-mark-32.svg'
import mark40 from '@/design-system/brand/emudome-mark-40.svg'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-end gap-8'
const ex = 'flex flex-col items-center gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const redrawn = [
  { size: 40, src: mark40 },
  { size: 32, src: mark32 },
  { size: 24, src: mark24 },
  { size: 20, src: mark20 },
  { size: 16, src: mark16 },
]
</script>

<template>
  <section :class="block">
    <h3 :class="head">Marchio</h3>
    <div :class="row">
      <div v-for="width in [280, 120]" :key="width" :class="ex">
        <img :src="large" :width="width" alt="EmuDome" />
        <span :class="cap">emudome-mark · {{ width }}</span>
      </div>
      <div v-for="mark in redrawn" :key="mark.size" :class="ex">
        <img :src="mark.src" :width="mark.size" :height="mark.size" alt="EmuDome" />
        <span :class="cap">{{ mark.size }}</span>
      </div>
    </div>
  </section>
</template>
