<script setup lang="ts">
// Kit «Slider» (project/components/Slider/preview.html): continuous, by steps with its marks, focus
// on the thumb, unavailable, per density.
// Each sample only at its own density, the one chosen at the top of the page.
import { onMounted, reactive } from 'vue'
import { Field } from '@/design-system/components/field'
import { Slider, SpeedSlider } from '@/design-system/components/slider'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const w = (px: number) => ({ width: `${px}px` })

const v = reactive({ volume: 45, speed: 1, dead: 15, cpu: 50 })
// The focus state is drawn on the thumb, which the Slider renders inside: marked once mounted.
onMounted(() =>
  document
    .querySelectorAll('[data-kit-focus] [role="slider"]')
    .forEach(t => t.setAttribute('data-nav-focus', '')),
)
const speeds = ['100 %', '200 %', '300 %', '400 %', '500 %']
// Ridisegno 2 · 03: the stops as the speed settings' options give them (fake words here).
const slow = [
  { value: '0.25', label: '0,25×' },
  { value: '0.5', label: '0,5×' },
  { value: '0.75', label: '0,75×' },
]
const normal = { value: '1', label: '1×' }
const fast = [
  { value: '2', label: '2×' },
  { value: '3', label: '3×' },
  { value: '4', label: '4×' },
  { value: 'max', label: 'Massima', short: 'Max' },
]
const sp = reactive({ now: '1', slow: '0.5', fast: '4' })
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Volume dei giochi" :style="w(320)">
          <Slider v-model="v.volume" :value-text="`${v.volume} %`" :labelledby="f.labelId" />
        </Field>
        <span :class="cap">Valore continuo, a destra il valore</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Veloce" :style="w(320)">
          <Slider
            v-model="v.speed"
            :min="0"
            :max="4"
            marks
            :value-text="speeds[v.speed]!"
            :labelledby="f.labelId"
          />
        </Field>
        <span :class="cap">A passi, con i segni</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Zona morta della levetta" :style="w(320)">
          <Slider
            v-model="v.dead"
            :value-text="`${v.dead} %`"
            :labelledby="f.labelId"
            data-kit-focus
          />
        </Field>
        <span :class="cap">Focus sul pomello</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Velocità del processore emulato" :style="w(320)">
          <Slider v-model="v.cpu" value-text="100 %" :labelledby="f.labelId" disabled />
        </Field>
        <span :class="cap">Non disponibile</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Volume dei giochi" :style="w(326)">
          <Slider v-model="v.volume" :value-text="`${v.volume} %`" :labelledby="f.labelId" />
        </Field>
        <span :class="cap">Pomello 24, area di tocco 48</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Volume dei giochi" :style="w(720)">
          <Slider
            v-model="v.volume"
            :value-text="`${v.volume} %`"
            :labelledby="f.labelId"
            data-kit-focus
          />
        </Field>
        <span :class="cap">Pomello 32; sinistra e destra cambiano il valore</span>
      </div>
    </div>
  </section>
  <!-- Ridisegno 2 · 03: SpeedSlider (DS.md «SpeedSlider»; frames a06-000, a11-049, a11-201), in
       the density chosen at the top. -->
  <section :class="block">
    <h3 :class="head">Ridisegno 2 · 03: SpeedSlider</h3>
    <div :class="row">
      <div :class="ex">
        <SpeedSlider
          v-model="sp.now"
          :slow-stops="slow"
          :normal="normal"
          :fast-stops="fast"
          :style="w(is(KitDensity.Tv) ? 900 : 340)"
        />
        <span :class="cap">ed-speed: un pomello, velocità del momento ({{ sp.now }})</span>
      </div>
      <div :class="ex">
        <SpeedSlider
          v-model:slow="sp.slow"
          v-model:fast="sp.fast"
          range
          :slow-stops="slow"
          :normal="normal"
          :fast-stops="fast"
          :style="w(is(KitDensity.Tv) ? 900 : 340)"
        />
        <span :class="cap"
          >ed-speed--range: Lento {{ sp.slow }} e Veloce {{ sp.fast }}, scritti al rilascio o 600 ms
          dopo l’ultimo tasto</span
        >
      </div>
    </div>
  </section>
</template>
