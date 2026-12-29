<script setup lang="ts">
// Kit «CaptureField» (project/components/CaptureField/preview.html): a key assigned, listening with
// the countdown, in conflict, empty, per density; «Cambia» as a small Low Button beside the value.
// Each sample only at its own density, the one chosen at the top of the page.
import { ref } from 'vue'
import { Pencil } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { CaptureField } from '@/design-system/components/capture-field'
import { Field } from '@/design-system/components/field'
import { Kbd, KbdShape } from '@/design-system/components/kbd'
import { KitDensity, useKit } from '@/design-system/kit/kitState'
import { useDsTexts } from '@/design-system/lib/texts'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const w = (px: number) => ({ width: `${px}px` })
// «Premi un tasto», «Nessun tasto» are the field's own; «Cambia» and the cancel hints the screen's,
// from the same design system texts.
const texts = useDsTexts()

// The first field listens for real: a press starts it, Esc stops it (no key is assigned here).
const listening = ref(false)
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Salva nello slot rapido" :style="w(220)">
          <CaptureField
            :labelledby="f.labelId"
            :listening="listening"
            :countdown="5"
            @start="listening = true"
            @cancel="listening = false"
            ><Kbd>F1</Kbd></CaptureField
          >
        </Field>
        <span :class="cap">Tasto assegnato</span>
      </div>
      <div :class="ex">
        <Field
          v-slot="f"
          label="Salva nello slot rapido"
          :help="texts.captureCancelKeyboard"
          :style="w(220)"
        >
          <CaptureField :labelledby="f.labelId" listening :countdown="5" />
        </Field>
        <span :class="cap">In ascolto: conto alla rovescia</span>
      </div>
      <div :class="ex">
        <Field
          v-slot="f"
          label="Carica"
          warning="F1 è già usato da «Salva nello slot rapido»: premendolo qui lo togli da lì."
          :style="w(300)"
        >
          <CaptureField :labelledby="f.labelId" conflict><Kbd>F1</Kbd></CaptureField>
        </Field>
        <span :class="cap">In conflitto</span>
      </div>
      <div :class="ex">
        <Field v-slot="f" label="Turbo A" :style="w(220)">
          <CaptureField :labelledby="f.labelId" />
        </Field>
        <span :class="cap">Vuoto</span>
      </div>
      <div :class="ex">
        <span class="flex items-center gap-2 text-body"
          ><Kbd>F5</Kbd>
          <Button :emphasis="ButtonEmphasis.Low" :size="ButtonSize.Small" :icon="Pencil">{{
            texts.captureChange
          }}</Button></span
        >
        <span :class="cap">Al posto di Quiet: «Cambia» mette il campo in ascolto</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <Field v-slot="f" label="Tasto A" :style="w(326)">
          <CaptureField :labelledby="f.labelId"><Kbd :shape="KbdShape.Face">A</Kbd></CaptureField>
        </Field>
        <span :class="cap">Con un controller collegato al telefono</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <Field
          v-slot="f"
          label="Salta"
          :help="texts.captureCancelController.replace('{key}', 'Home')"
          :style="w(480)"
        >
          <CaptureField :labelledby="f.labelId" listening :countdown="4" />
        </Field>
        <span :class="cap">In ascolto</span>
      </div>
    </div>
  </section>
</template>
