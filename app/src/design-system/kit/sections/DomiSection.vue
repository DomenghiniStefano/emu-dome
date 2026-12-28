<script setup lang="ts">
// Domì (the package's animazioni/domi.html, illustrazioni/Domi.md): the 12 actions, moving, and
// the 8 expressions, still.
import { Domi, DomiAction, DomiExpression } from '@/design-system/components/domi'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-end gap-x-8 gap-y-6'
const ex = 'flex flex-col items-center gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const actions = Object.values(DomiAction)
const expressions = Object.values(DomiExpression)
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
</template>
