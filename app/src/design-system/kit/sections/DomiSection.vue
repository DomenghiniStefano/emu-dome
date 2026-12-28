<script setup lang="ts">
// Domì (the package's animazioni/domi.html, illustrazioni/Domi.md): the 12 actions, moving, and
// the 8 expressions, still; then the colours as properties: EmuDome's amber beside another set, to
// show one set of properties recolours the whole of it (components/domi/README.md).
import { Domi, DomiAction, DomiExpression } from '@/design-system/components/domi'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-end gap-x-8 gap-y-6'
const ex = 'flex flex-col items-center gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const actions = Object.values(DomiAction)
const expressions = Object.values(DomiExpression)

// Another app's Domì: a teal set, every colour property given.
const teal = {
  '--ed-domi-c1': '#7fe3d6',
  '--ed-domi-c2': '#22b8a7',
  '--ed-domi-c3': '#137a6f',
  '--ed-domi-base': '#063b35',
  '--ed-domi-arm': '#1fa597',
  '--ed-domi-arm-shine': '#8ff0e4',
  '--ed-domi-ink': '#04211e',
  '--ed-domi-eye': '#b9fff6',
  '--ed-domi-eye-glow': 'rgb(185 255 246 / .55)',
  '--ed-domi-amber': '#22b8a7',
  '--ed-domi-zz': '#b9fff6',
}
</script>

<template>
  <section :class="block">
    <h3 :class="head">Le 12 azioni</h3>
    <div :class="row">
      <div v-for="a in actions" :key="a" :class="ex">
        <Domi :size="96" :action="a" :halo="a === DomiAction.Cheer" :zz="a === DomiAction.Sleep" />
        <span :class="cap">ed-domi--{{ a }}</span>
      </div>
      <div :class="ex">
        <Domi
          :size="96"
          :action="DomiAction.Rise"
          :then="DomiAction.Wave"
          :last="DomiAction.Idle"
        />
        <span :class="cap">rise · then-wave · last-idle</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Le 8 espressioni, ferme</h3>
    <div :class="row">
      <div v-for="e in expressions" :key="e" :class="ex">
        <Domi :size="96" :action="DomiAction.Idle" :expression="e" still />
        <span :class="cap">is-{{ e }}</span>
      </div>
      <div :class="ex">
        <Domi :size="64" :action="DomiAction.Idle" still />
        <span :class="cap">sotto 80: senza croce e tasti</span>
      </div>
      <div :class="ex">
        <Domi :size="96" :action="DomiAction.Idle" plain still />
        <span :class="cap">ed-domi--plain</span>
      </div>
      <div :class="ex">
        <Domi :size="96" :action="DomiAction.Idle" beam still />
        <span :class="cap">con il raggio</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Colori come proprietà</h3>
    <div :class="row">
      <div :class="ex">
        <Domi :size="160" :action="DomiAction.Wave" halo />
        <span :class="cap">EmuDome (predefinito)</span>
      </div>
      <div :class="ex">
        <Domi :size="160" :action="DomiAction.Wave" halo plain :style="teal" />
        <span :class="cap">un’altra app: le stesse proprietà in verde acqua</span>
      </div>
    </div>
  </section>
</template>
