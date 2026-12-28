<script setup lang="ts">
// Kit «Input» (project/components/Input/preview.html): the text field per state and density, the
// search (the top bar's trigger and the phone's field), and InputAction (clear, step arrows).
// Each sample only at its own density, the one chosen at the top of the page.
import { ref } from 'vue'
import { ChevronLeft, ChevronRight, X } from '@lucide/vue'
import { Field } from '@/design-system/components/field'
import {
  Input,
  InputAction,
  InputTrigger,
  InputType,
  TextArea,
} from '@/design-system/components/input'
import { Kbd, KbdRow } from '@/design-system/components/kbd'
import { KitDensity, useKit } from '@/design-system/kit/kitState'
import { useDsTexts } from '@/design-system/lib/texts'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density
const texts = useDsTexts()

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const frame = 'flex flex-col gap-3 rounded-lg bg-bg p-4 text-ink'
// The preview's demo widths (its inline styles), so the comparison lines up.
const w = (px: number) => ({ width: `${px}px` })

const empty = ref('')
const name = ref('Pocket Quest Advance')
const folder = ref('D:/Giochi/salv')
const search = ref('pocket')
const searchEmpty = ref('')
const searchFocus = ref('pocket')
const settings = ref('sync')
const speed = ref('Normale')
const fit = ref('Adatta')
const code = ref('02000000 0000270F\n02000004 00000063')
const r2Search = ref('audio')
const r2Notes = ref('')
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Nome del gioco" :style="w(260)">
          <Input :id="f.id" v-model="empty" placeholder="Come lo vuoi chiamare" />
        </Field>
        <span :class="cap">Vuoto, con il segnaposto</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Nome del gioco" help="Il nome del file non cambia" :style="w(260)">
          <Input :id="f.id" v-model="name" :aria-describedby="f.describedby" />
        </Field>
        <span :class="cap">Compilato, con l’aiuto</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Nome del gioco" :style="w(260)">
          <Input :id="f.id" v-model="name" data-nav-focus />
        </Field>
        <span :class="cap">Focus</span>
      </div>
      <div :class="ex">
        <Field
          v-slot="f"
          label="Cartella dei salvataggi"
          error="Questa cartella non esiste. Scegline un’altra."
          :style="w(260)"
        >
          <Input
            :id="f.id"
            v-model="folder"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </Field>
        <span :class="cap">Errore: cosa succede e cosa fare</span>
      </div>
      <div :class="ex">
        <Field
          v-slot="f"
          label="Nome del gioco"
          help="Il gioco è aperto: chiudilo per cambiargli nome."
          :style="w(260)"
        >
          <Input :id="f.id" v-model="name" disabled :aria-describedby="f.describedby" />
        </Field>
        <span :class="cap">Disabilitato: il perché nella riga d’aiuto</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Nome del gioco" :style="w(326)">
          <Input :id="f.id" v-model="name">
            <InputAction :icon="X" :label="texts.inputClear" />
          </Input>
        </Field>
        <span :class="cap">Altezza 48, testo 16; il bottone per cancellare</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Nome del gioco" :style="w(560)">
          <Input :id="f.id" v-model="name" data-nav-focus />
        </Field>
        <span :class="cap">Altezza 64: si scrive con la tastiera a schermo</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Ricerca · Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Input
          v-model="searchEmpty"
          :type="InputType.Search"
          aria-label="Cerca nella libreria"
          placeholder="Cerca nella libreria"
          :style="w(280)"
        />
        <span :class="cap">Vuoto</span>
      </div>
      <div :class="ex">
        <Input
          v-model="searchFocus"
          :type="InputType.Search"
          aria-label="Cerca nella libreria"
          data-nav-focus
          :style="w(280)"
        />
        <span :class="cap">Con la ricerca e il focus</span>
      </div>
      <div :class="ex">
        <InputTrigger placeholder="Cerca giochi, azioni e impostazioni" :style="w(280)">
          <KbdRow><Kbd>Ctrl</Kbd><Kbd>K</Kbd></KbdRow>
        </InputTrigger>
        <span :class="cap">Nella barra in alto: apre la ricerca ovunque</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Ricerca · Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <Input
          v-model="search"
          :type="InputType.Search"
          aria-label="Cerca nella libreria"
          placeholder="Cerca nella libreria"
          :style="w(326)"
        />
        <span :class="cap">A tutta larghezza in cima alla lista</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">InputAction</h3>
    <div :class="row">
      <div :class="frame" :style="w(360)">
        <Input v-model="settings" :type="InputType.Search" aria-label="Cerca nelle impostazioni" />
        <Input v-model="speed" aria-label="Velocità" class="text-center" :style="w(200)">
          <template #before><InputAction :icon="ChevronLeft" label="Meno" /></template>
          <InputAction :icon="ChevronRight" label="Più" />
        </Input>
      </div>
      <div :class="ex">
        <Input
          v-model="fit"
          aria-label="Dimensione dell’immagine"
          class="text-center"
          readonly
          :style="w(280)"
        >
          <template #before
            ><InputAction :icon="ChevronLeft" :label="texts.inputPrevious" disabled
          /></template>
          <InputAction :icon="ChevronRight" :label="texts.inputNext" />
        </Input>
        <span :class="cap">‹ non disponibile al primo valore</span>
      </div>
    </div>
  </section>
  <!-- Ridisegno 16: not in the Kit (the details' cheat code, one per line). -->
  <section :class="block">
    <h3 :class="head">TextArea · Ridisegno 16</h3>
    <div :class="row">
      <Field v-slot="f" label="Codice" :style="w(360)">
        <TextArea :id="f.id" v-model="code" class="font-mono" />
      </Field>
      <Field v-slot="f" label="Codice" help="Non disponibile" :style="w(360)">
        <TextArea :id="f.id" v-model="code" disabled :aria-describedby="f.describedby" />
      </Field>
    </div>
  </section>
  <!-- Ridisegno 2 · 03: ed-input--search, --multiline, --code at the density chosen at the top. -->
  <section :class="block">
    <h3 :class="head">Ridisegno 2 · 03: ricerca, più righe, codice</h3>
    <div :class="row">
      <div :class="ex">
        <Input
          v-model="r2Search"
          :type="InputType.Search"
          placeholder="Cerca nelle impostazioni"
          aria-label="Cerca nelle impostazioni"
          :style="w(320)"
        />
        <span :class="cap">ed-input--search: una sola ×, «{{ texts.inputClear }}»</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Note" :style="w(320)">
          <TextArea :id="f.id" v-model="r2Notes" :aria-describedby="f.describedby" />
        </Field>
        <span :class="cap">ed-input--multiline: cresce con il testo</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Codice" :style="w(320)">
          <TextArea :id="f.id" v-model="code" code :aria-describedby="f.describedby" />
        </Field>
        <span :class="cap">ed-input--code</span>
      </div>
    </div>
  </section>
</template>
