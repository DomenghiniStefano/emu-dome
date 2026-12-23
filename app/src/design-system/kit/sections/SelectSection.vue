<script setup lang="ts">
// Kit «Select» (project/components/Select/preview.html): closed, a long value cut, focus, inline in a
// title, per density. The open list is the real one: open a field (click, A or Enter) to see it,
// the chosen option with its mark and the cursor with its ring.
// Each sample only at its own density, the one chosen at the top of the page.
import { reactive } from 'vue'
import { Field } from '@/design-system/components/field'
import { Select, SelectForm } from '@/design-system/components/select'
import { SettingLayout, SettingRow } from '@/design-system/components/setting-row'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const w = (px: number) => ({ width: `${px}px` })

const languages = [
  { value: 'system', label: 'Come il sistema' },
  { value: 'it', label: 'Italiano' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'de', label: 'Deutsch' },
]
const outputs = [
  { value: 'realtek', label: 'Altoparlanti (Realtek High Definition Audio)' },
  { value: 'hdmi', label: 'Monitor (HDMI)' },
]
const consoles = [
  { value: 'gba', label: 'giochi GBA' },
  { value: 'nds', label: 'giochi DS' },
  { value: 'n3ds', label: 'giochi 3DS' },
]
const v = reactive({ lang: 'it', out: 'realtek', console: 'nds' })
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Lingua" :style="w(260)">
          <Select v-model="v.lang" :options="languages" :labelledby="f.labelId" />
        </Field>
        <span :class="cap">Chiuso (aprilo per l’elenco)</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Uscita audio" :style="w(260)">
          <Select v-model="v.out" :options="outputs" :labelledby="f.labelId" />
        </Field>
        <span :class="cap">Valore lungo: tagliato, intero nel tooltip</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Lingua" :style="w(260)">
          <Select v-model="v.lang" :options="languages" :labelledby="f.labelId" data-nav-focus />
        </Field>
        <span :class="cap">Focus</span>
      </div>
      <div :class="ex">
        <span class="text-title font-semibold whitespace-nowrap"
          >Impostazioni dei
          <Select
            v-model="v.console"
            :options="consoles"
            :form="SelectForm.Inline"
            aria-label="Console"
        /></span>
        <span :class="cap">In linea, dentro un titolo</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Lingua" :style="w(326)">
          <Select v-model="v.lang" :options="languages" :labelledby="f.labelId" />
        </Field>
        <span :class="cap">L’elenco</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Lingua" :style="w(326)">
          <Select
            v-model="v.lang"
            :options="languages"
            :labelledby="f.labelId"
            sheet
            title="Lingua"
          />
        </Field>
        <span :class="cap">sheet: il foglio dal basso con le scelte</span>
      </div>
      <div :class="ex">
        <SettingRow
          v-slot="p"
          as="label"
          :layout="SettingLayout.Keep"
          title="Lingua"
          :chosen="languages.find(l => l.value === v.lang)?.label"
          :style="w(326)"
        >
          <Select
            :id="p.controlId"
            v-model="v.lang"
            :options="languages"
            :form="SelectForm.Row"
            sheet
            title="Lingua"
            :labelledby="p.labelledby"
            :aria-describedby="p.describedby"
          />
        </SettingRow>
        <span :class="cap">Row: la riga del telefono, il valore sotto il nome (Impostazioni)</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Lingua" :style="w(480)">
          <Select v-model="v.lang" :options="languages" :labelledby="f.labelId" data-nav-focus />
        </Field>
        <span :class="cap">Altezza 64; A apre l’elenco</span>
      </div>
    </div>
  </section>
</template>
