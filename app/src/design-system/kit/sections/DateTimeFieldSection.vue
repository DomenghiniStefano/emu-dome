<script setup lang="ts">
// Kit «DateTimeField» (project/components/DateTimeField/preview.html): at rest, editing a part,
// unavailable, per density.
// Each sample only at its own density, the one chosen at the top of the page.
import { ref } from 'vue'
import { Field } from '@/design-system/components/field'
import { DateTimeField } from '@/design-system/components/date-time-field'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const w = (px: number) => ({ width: `${px}px` })

const clock = ref('2026-12-10T18:30')
const years = { minYear: 1980, maxYear: 2099, locale: 'it-IT' }
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Field
          v-slot="f"
          label="Orologio del gioco"
          help="Per i giochi che usano l’ora della console"
          :style="w(280)"
        >
          <DateTimeField
            v-model="clock"
            v-bind="years"
            :labelledby="f.labelId"
            :describedby="f.describedby"
          />
        </Field>
        <span :class="cap">A riposo</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Orologio del gioco" :style="w(280)">
          <DateTimeField v-model="clock" v-bind="years" :labelledby="f.labelId" data-nav-focus />
        </Field>
        <span :class="cap"
          >Focus; in modifica (A, o un clic) una parte alla volta, le frecce cambiano il
          valore</span
        >
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Orologio del gioco" :style="w(280)">
          <DateTimeField v-model="clock" v-bind="years" :labelledby="f.labelId" disabled />
        </Field>
        <span :class="cap">Disabilitato</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Orologio del gioco" :style="w(326)">
          <DateTimeField v-model="clock" v-bind="years" :labelledby="f.labelId" />
        </Field>
        <span :class="cap">Altezza 48 (il selettore del telefono non è ancora collegato)</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Orologio del gioco" :style="w(560)">
          <DateTimeField v-model="clock" v-bind="years" :labelledby="f.labelId" data-nav-focus />
        </Field>
        <span :class="cap">Altezza 64; la croce cambia la parte, su e giù il valore</span>
      </div>
    </div>
  </section>
</template>
