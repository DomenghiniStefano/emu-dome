<script setup lang="ts">
// Kit «RadioGroup» (project/components/RadioGroup/preview.html): options with a description, focus,
// unavailable, per density; in TV the focus on an option other than the chosen one.
// Each sample only at its own density, the one chosen at the top of the page.
import { ref } from 'vue'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'

const latency = ref('balanced')
const lang = ref('it')
const system = ref('system')
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <RadioGroup v-model="latency" label="Latenza dell’audio">
          <RadioGroupItem value="low" hint="Risponde prima, può gracchiare">Bassa</RadioGroupItem>
          <RadioGroupItem value="balanced" hint="Va bene quasi sempre">Bilanciata</RadioGroupItem>
          <RadioGroupItem value="safe" hint="Per i dispositivi lenti">Sicura</RadioGroupItem>
        </RadioGroup>
        <span :class="cap">Una tra più opzioni, con descrizione (Latenza dell’audio)</span>
      </div>
      <div :class="ex">
        <RadioGroup v-model="lang" label="Lingua">
          <RadioGroupItem value="it" data-nav-focus>Italiano</RadioGroupItem>
          <RadioGroupItem value="en">English</RadioGroupItem>
        </RadioGroup>
        <span :class="cap">Focus</span>
      </div>
      <div :class="ex">
        <RadioGroup v-model="system" label="Lingua" disabled>
          <RadioGroupItem value="system">Come il sistema</RadioGroupItem>
        </RadioGroup>
        <span :class="cap">Disabilitato</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <RadioGroup v-model="latency" label="Latenza dell’audio">
          <RadioGroupItem value="balanced" hint="Va bene quasi sempre">Bilanciata</RadioGroupItem>
          <RadioGroupItem value="safe" hint="Per i dispositivi lenti">Sicura</RadioGroupItem>
        </RadioGroup>
        <span :class="cap">Riga alta 48</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <RadioGroup v-model="latency" label="Latenza dell’audio">
          <RadioGroupItem value="balanced">Bilanciata</RadioGroupItem>
          <RadioGroupItem value="safe" data-nav-focus>Sicura</RadioGroupItem>
        </RadioGroup>
        <span :class="cap">Riga alta 64: focus su un’opzione diversa da quella scelta</span>
      </div>
    </div>
  </section>
</template>
