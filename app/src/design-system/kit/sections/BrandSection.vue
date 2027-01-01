<script setup lang="ts">
// EmuDome's mark, «Domì spento» (brand/, Trello #503): one drawing with its glow (not square: its
// margin belongs to the glow), shown large and scaled down to the icons' sizes, never redrawn.
// Domì waking up from it is the splash (Onboarding).
import large from '@/design-system/brand/emudome-mark.svg'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-end gap-8'
const ex = 'flex flex-col items-center gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const scaled = [40, 32, 24, 20, 16]
</script>

<template>
  <section :class="block">
    <h3 :class="head">Marchio</h3>
    <div :class="row">
      <div v-for="width in [280, 120]" :key="width" :class="ex">
        <img :src="large" :width="width" alt="EmuDome" />
        <span :class="cap">emudome-mark · {{ width }}</span>
      </div>
      <div v-for="size in scaled" :key="size" :class="ex">
        <img :src="large" :width="size" alt="EmuDome" />
        <span :class="cap">{{ size }}</span>
      </div>
    </div>
  </section>
</template>
