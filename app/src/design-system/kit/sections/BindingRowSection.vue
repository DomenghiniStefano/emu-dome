<script setup lang="ts">
// Kit «BindingRow» (project/components/BindingRow/preview.html): the game's keys and the shortcuts,
// changed, in conflict, listening, the key already used with its Banner, «Solo DS e 3DS», «Solo DS»,
// «Prossimamente», the keyboard-only key, per density, and the Shortcuts on the phone with the key
// under the name. Each sample only at its own density, the one chosen at the top of the page. The
// first «Start» listens for real: a press starts it, Esc stops it.
import { ref } from 'vue'
import {
  BindingGroup,
  BindingHead,
  BindingHeadKind,
  BindingRow,
} from '@/design-system/components/binding-row'
import { Kbd, KbdRow, KbdShape } from '@/design-system/components/kbd'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const w = (px: number) => ({ width: `${px}px` })
const { Face, Shoulder } = KbdShape

const listening = ref(false)
// The key already used: the Banner closes on any choice.
const resolve = ref<string | undefined>('L lo usa già L.')
const reopen = () => (resolve.value = 'L lo usa già L.')
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania · tasti del gioco</h3>
    <div :class="row">
      <div :class="ex">
        <BindingGroup label="Tasti del gioco" :style="w(720)">
          <BindingHead :kind="BindingHeadKind.Game" />
          <BindingRow title="A" where="a destra"><Kbd :shape="Face">B</Kbd></BindingRow>
          <BindingRow title="B" where="in basso" modified><Kbd :shape="Face">A</Kbd></BindingRow>
          <BindingRow title="L" warning="L lo usa anche Select."
            ><Kbd :shape="Shoulder">L</Kbd></BindingRow
          >
          <BindingRow title="R"><Kbd :shape="Shoulder">R</Kbd></BindingRow>
          <BindingRow title="Select" modified warning="L lo usa anche L."
            ><Kbd :shape="Shoulder">L</Kbd></BindingRow
          >
          <BindingRow
            title="Start"
            :listening="listening"
            :countdown="4"
            @capture="listening = true"
            @abort="listening = false"
            ><Kbd :shape="Shoulder">Start</Kbd></BindingRow
          >
        </BindingGroup>
        <span :class="cap"
          >Ogni riga una SettingRow con il CaptureField accanto, nella stessa colonna. «Modificato»
          e «Ripristina»; due tasti sullo stesso pulsante: avviso su tutte e due le righe. Start:
          premi per ascoltare, Esc annulla</span
        >
      </div>
    </div>
    <h3 :class="head">Scrivania · tasto già usato</h3>
    <div :class="row">
      <div :class="ex">
        <BindingGroup label="Tasti del gioco" :style="w(720)">
          <BindingRow
            title="Select"
            :resolve="resolve"
            @capture="reopen"
            @move="resolve = undefined"
            @swap="resolve = undefined"
            @cancel="resolve = undefined"
            ><Kbd :shape="Shoulder">L</Kbd></BindingRow
          >
        </BindingGroup>
        <span :class="cap"
          >Il Banner sotto la riga prende il focus su «Sposta qui»; ogni scelta lo chiude e rende il
          focus al campo (premi il campo per riaprirlo)</span
        >
      </div>
    </div>
    <h3 :class="head">Scrivania · tasti del gioco sulla tastiera</h3>
    <div :class="row">
      <div :class="ex">
        <BindingGroup label="Tasti del gioco" :style="w(720)">
          <BindingHead :kind="BindingHeadKind.GameKeyboard" />
          <BindingRow title="A" where="a destra"><Kbd>X</Kbd></BindingRow>
          <BindingRow title="Start" listening :countdown="4" />
        </BindingGroup>
      </div>
    </div>
    <h3 :class="head">Scrivania · scorciatoie</h3>
    <div :class="row">
      <div :class="ex">
        <BindingGroup label="Scorciatoie" :style="w(720)">
          <BindingHead :kind="BindingHeadKind.Shortcuts" />
          <!-- Ridisegno 2 · 13: a line under the name (package a09-012). -->
          <BindingRow title="Apri o chiudi il menu rapido" desc="Puoi usare anche il pulsante Home."
            ><KbdRow
              ><Kbd :shape="Shoulder">L3</Kbd><Kbd :shape="Shoulder">Start</Kbd></KbdRow
            ></BindingRow
          >
          <BindingRow title="Salva nello slot rapido"
            ><KbdRow
              ><Kbd :shape="Shoulder">L3</Kbd><Kbd :shape="Shoulder">R</Kbd></KbdRow
            ></BindingRow
          >
          <BindingRow title="Veloce (tieni premuto)"
            ><KbdRow
              ><Kbd :shape="Shoulder">L3</Kbd><Kbd :shape="Shoulder">R2</Kbd></KbdRow
            ></BindingRow
          >
          <BindingRow title="Chiudi il coperchio" ds-only
            ><KbdRow
              ><Kbd :shape="Shoulder">L3</Kbd><Kbd :shape="Shoulder">Select</Kbd></KbdRow
            ></BindingRow
          >
          <BindingRow title="Microfono finché tieni premuto" nds-only
            ><KbdRow
              ><Kbd :shape="Shoulder">L3</Kbd><Kbd :shape="Shoulder">R3</Kbd></KbdRow
            ></BindingRow
          >
          <BindingRow title="Riavvolgi" soon
            ><KbdRow
              ><Kbd :shape="Shoulder">L3</Kbd><Kbd :shape="Shoulder">L2</Kbd></KbdRow
            ></BindingRow
          >
          <BindingRow title="A schermo intero" fixed="F11" />
        </BindingGroup>
        <span :class="cap"
          >Combinazioni senza «+». «Solo DS e 3DS» dove vale, «Prossimamente» per ciò che non c’è
          ancora; il tasto fisso della tastiera si legge e non si cambia</span
        >
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <BindingGroup label="Tasti del gioco" :style="w(360)">
          <BindingHead :kind="BindingHeadKind.Game" />
          <BindingRow title="A" where="a destra"><Kbd :shape="Face">B</Kbd></BindingRow>
          <BindingRow title="B" where="in basso" modified><Kbd :shape="Face">A</Kbd></BindingRow>
          <BindingRow title="Start" listening controller :countdown="4" />
          <BindingRow title="Salva nello slot rapido"
            ><KbdRow
              ><Kbd :shape="Shoulder">L3</Kbd><Kbd :shape="Shoulder">R</Kbd></KbdRow
            ></BindingRow
          >
        </BindingGroup>
        <span :class="cap"
          >Con un controller collegato al telefono: il tasto resta accanto, colonna 192</span
        >
      </div>
    </div>
    <h3 :class="head">Telefono · Scorciatoie (ed-bind-under)</h3>
    <div :class="row">
      <div :class="ex">
        <BindingGroup label="Scorciatoie" under :style="w(360)">
          <BindingHead :kind="BindingHeadKind.Shortcuts" />
          <BindingRow title="Salva nello slot rapido"
            ><KbdRow
              ><Kbd :shape="Shoulder">Select</Kbd><Kbd :shape="Shoulder">R</Kbd></KbdRow
            ></BindingRow
          >
          <BindingRow title="Carica dallo slot rapido" modified
            ><KbdRow
              ><Kbd :shape="Shoulder">Select</Kbd><Kbd :shape="Shoulder">L</Kbd></KbdRow
            ></BindingRow
          >
          <BindingRow title="Apri il menu rapido"
            ><KbdRow
              ><Kbd :shape="Shoulder">Select</Kbd><Kbd :shape="Shoulder">Start</Kbd></KbdRow
            ></BindingRow
          >
          <BindingRow title="Veloce (tieni premuto)"
            ><KbdRow><Kbd :shape="Shoulder">R2</Kbd></KbdRow></BindingRow
          >
        </BindingGroup>
        <span :class="cap"
          >Solo nelle Scorciatoie: il tasto sotto il nome, a tutta larghezza; niente riga delle
          colonne</span
        >
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <BindingGroup label="Tasti del gioco" :style="w(1100)">
          <BindingHead :kind="BindingHeadKind.Game" />
          <BindingRow title="A" where="a destra"><Kbd :shape="Face">B</Kbd></BindingRow>
          <BindingRow title="B" where="in basso" modified><Kbd :shape="Face">A</Kbd></BindingRow>
          <BindingRow title="Start" listening controller :countdown="4" />
        </BindingGroup>
        <span :class="cap"
          >La riga è l’unità del focus: A avvia l’ascolto, B tenuto annulla, X ripristina</span
        >
      </div>
    </div>
  </section>
</template>
