<script setup lang="ts">
// Kit «Checkbox» (project/components/Checkbox/preview.html): on, off, mixed, focus, unavailable with
// its reason, per density.
// Each sample only at its own density, the one chosen at the top of the page.
import { reactive } from 'vue'
import { Checkbox, CheckboxGroup } from '@/design-system/components/checkbox'
// Ridisegno 26: the box alone, drawn by a row that is the control.
import { CheckboxMark } from '@/design-system/components/checkbox'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const col = 'flex flex-col'
const cap = 'mt-1 font-mono text-caption text-ink-faint'

const on = reactive({
  fav: true,
  never: false,
  hidden: false,
  ask: false,
  device: true,
  sync: false,
})
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <CheckboxGroup label="Mostra">
          <Checkbox v-model="on.fav">Solo i preferiti</Checkbox>
          <Checkbox v-model="on.never">Mai giocati</Checkbox>
          <Checkbox v-model="on.hidden">Anche i giochi nascosti</Checkbox>
        </CheckboxGroup>
        <span :class="cap">Più voci di un elenco (Mostra, nella libreria)</span>
      </div>
      <div :class="ex">
        <Checkbox mixed>Tutte le console</Checkbox>
        <span :class="cap">Alcune scelte (gruppo misto)</span>
      </div>
      <div :class="ex">
        <Checkbox v-model="on.ask" data-nav-focus>Non chiedermelo più</Checkbox>
        <span :class="cap">Focus</span>
      </div>
      <div :class="ex">
        <div :class="col">
          <Checkbox v-model="on.device" disabled>Solo su questo dispositivo</Checkbox>
          <Checkbox v-model="on.sync" disabled hint="Collega un account per usarla"
            >Sincronizza i salvataggi</Checkbox
          >
        </div>
        <span :class="cap">Disabilitato, con il perché</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <CheckboxGroup label="Mostra">
          <Checkbox v-model="on.fav">Solo i preferiti</Checkbox>
          <Checkbox v-model="on.never">Mai giocati</Checkbox>
        </CheckboxGroup>
        <span :class="cap">Riga alta 48: si tocca tutta</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <CheckboxGroup label="Mostra">
          <Checkbox v-model="on.fav" data-nav-focus>Solo i preferiti</Checkbox>
          <Checkbox v-model="on.never">Mai giocati</Checkbox>
        </CheckboxGroup>
        <span :class="cap">Riga alta 64</span>
      </div>
    </div>
  </section>

  <!-- Ridisegno 26: the box alone (CheckboxMark), the row around it is the control. -->
  <section :class="block">
    <h3 :class="head">Solo la casella</h3>
    <div :class="row">
      <div v-for="s in ['on', 'off', 'mixed'] as const" :key="s" :class="ex">
        <CheckboxMark :state="s" />
        <span :class="cap">{{ s }}</span>
      </div>
    </div>
  </section>
</template>
