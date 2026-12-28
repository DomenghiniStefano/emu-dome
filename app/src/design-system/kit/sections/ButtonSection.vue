<script setup lang="ts">
// Kit «Button» (project/components/Button/preview.html), block by block, in the page's theme,
// accent and density; the phone and TV blocks set their own density as the card does. Hover cannot
// be drawn at rest: move the pointer over a button. The focus is drawn with the ring nav.ts shows
// (`data-nav-focus`, `?nav` on the page's URL).
import { Bell, Camera, Ellipsis, Heart, History, Play, Plus, Save, Search } from '@lucide/vue'
import { File, Settings, SlidersHorizontal, Trash2, Undo2, VolumeX } from '@lucide/vue'
import { ArrowLeft, Power } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { Kbd, KbdTone } from '@/design-system/components/kbd'
import { ACCENT_IDS } from '@/design-system/lib/accent'
import { Surface } from '@/design-system/lib/surface'

const { High, Low } = ButtonEmphasis
const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const line = 'flex flex-wrap items-center gap-3'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
</script>

<template>
  <section :class="block">
    <h3 :class="head">Indietro, Pericolo sul neutro, High spento (alla densità della pagina)</h3>
    <div :class="row">
      <div :class="ex">
        <Button back :icon="ArrowLeft">Libreria</Button>
        <span :class="cap">ed-btn--back · 36 · 44, in TV non c’è</span>
      </div>
      <div :class="ex">
        <Button :tone="ButtonTone.DangerInk" :icon="Power">Chiudi il gioco</Button>
        <span :class="cap">ed-btn--danger-ink · velo tonale, testo danger</span>
      </div>
      <div :class="ex">
        <Button :emphasis="Low" :tone="ButtonTone.DangerInk">Elimina</Button>
        <span :class="cap">Low · danger-ink (piede del Dialog di base)</span>
      </div>
      <div :class="ex">
        <Button :emphasis="High" disabled>Salva</Button>
        <span :class="cap">High spento = Medium spento</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scrivania · varianti</h3>
    <div :class="row">
      <div :class="ex">
        <Button :emphasis="High" :icon="Play">Riprendi</Button>
        <span :class="cap">High · una per decision context</span>
      </div>
      <div :class="ex">
        <Button :icon="Heart">Aggiungi ai preferiti</Button><span :class="cap">Medium</span>
      </div>
      <div :class="ex"><Button :emphasis="Low">Annulla</Button><span :class="cap">Low</span></div>
      <div :class="ex">
        <Button :tone="ButtonTone.Danger" :icon="Trash2">Elimina il salvataggio</Button>
        <span :class="cap">Medium · Danger</span>
      </div>
      <div :class="ex">
        <Button :emphasis="High" :size="ButtonSize.Large" :icon="Play">Gioca</Button>
        <span :class="cap">High nella Scena · lg, piatto</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scrivania · con gli accenti</h3>
    <div class="flex flex-wrap items-start gap-x-10 gap-y-6">
      <div v-for="a in ACCENT_IDS" :key="a" :data-accent="a" :class="[ex, 'gap-3']">
        <Button :emphasis="High" :icon="Play">Riprendi</Button>
        <Button :emphasis="High" :size="ButtonSize.Large" :icon="Play">Gioca</Button>
        <span :class="cap">data-accent="{{ a }}"</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scrivania · misure e sola icona</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="line">
          <Button :size="ButtonSize.Small" :icon="Undo2">Ripristina</Button>
          <Button :icon="Undo2">Ripristina</Button>
          <Button :size="ButtonSize.Large" :icon="Undo2">Ripristina</Button>
        </div>
        <span :class="cap">sm 28 · md 32 · lg 40</span>
      </div>
      <div :class="ex">
        <div :class="line">
          <Button :emphasis="Low" :size="ButtonSize.Small" :icon="Settings" label="Impostazioni" />
          <Button :emphasis="Low" :icon="Ellipsis" label="Altre azioni" />
          <Button :icon="Search" label="Cerca" />
        </div>
        <span :class="cap">Sola icona: quadrato, nome in aria-label e tooltip</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scrivania · stati</h3>
    <div :class="row">
      <div :class="ex">
        <Button :icon="Plus" data-nav-focus>Aggiungi una cartella</Button>
        <span :class="cap">Focus da tastiera o controller</span>
      </div>
      <div :class="ex">
        <div :class="line">
          <Button :icon="VolumeX" aria-pressed="true">Muto</Button>
          <Button :icon="Camera" aria-pressed="false">Screenshot</Button>
        </div>
        <span :class="cap">Interruttore: acceso e spento (aria-pressed)</span>
      </div>
      <div :class="ex">
        <div class="flex flex-col items-start gap-1">
          <Button disabled aria-describedby="kit-btn-why">Esporta</Button>
          <p id="kit-btn-why" class="m-0 text-caption text-ink-muted">
            Ancora nessun salvataggio da esportare.
          </p>
        </div>
        <span :class="cap">Non disponibile: aria-disabled, il perché sotto, collegato</span>
      </div>
      <div :class="ex">
        <Button :emphasis="High" busy>Salva nel cloud</Button>
        <span :class="cap">In attesa: tiene larghezza e colore</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row" data-density="touch">
      <div :class="ex">
        <div
          class="flex w-full max-w-sm flex-col gap-3 rounded-lg border border-outline-variant bg-surface p-4"
        >
          <Button :emphasis="High" :size="ButtonSize.Large" :icon="Play" block>Riprendi</Button>
          <div :class="line">
            <Button :icon="Heart">Preferiti</Button>
            <Button :emphasis="Low">Annulla</Button>
            <span class="flex-1" />
            <Button
              :emphasis="Low"
              :size="ButtonSize.Small"
              :icon="Ellipsis"
              label="Altre azioni"
            />
          </div>
        </div>
        <span :class="cap"
          >High lg 56 block (a tutta larghezza) · md 48 · sola icona sm 40 con area 48</span
        >
      </div>
      <div :class="ex">
        <div
          class="flex w-full max-w-sm items-start gap-3 rounded-lg border border-outline-variant bg-surface p-4"
        >
          <span class="flex-1 text-body">Aggiungi un effetto da file</span>
          <Button :size="ButtonSize.Small" :icon="File" shrink>
            <span class="truncate">crt-royale-kurozumi-scanlines.slangp</span>
          </Button>
        </div>
        <span :class="cap"
          >shrink: il nome del file scelto, tagliato alla larghezza del bottone</span
        >
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Con un conteggio</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="line">
          <Button :icon="SlidersHorizontal" label="Ordina e filtra: 2 filtri accesi" :count="2" />
          <Button :emphasis="Low" :icon="Bell" label="Notifiche: 5 da leggere" :count="5" />
          <Button :emphasis="Low" :icon="Bell" label="Notifiche: novità da leggere" dot />
        </div>
        <span :class="cap"
          >Badge Conteggio dopo l’icona · il numero anche nel nome accessibile · Ridisegno 2: `dot`,
          il solo punto (ed-btn__badge--dot)</span
        >
      </div>
      <div :class="ex" data-density="touch">
        <div :class="line">
          <Button :icon="SlidersHorizontal" label="Ordina e filtra: 2 filtri accesi" :count="2" />
        </div>
        <span :class="cap">Telefono</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row" data-layout="tv">
      <div :class="ex">
        <div :class="[line, 'gap-6']">
          <Button :emphasis="High" :size="ButtonSize.Large" :icon="Play">Riprendi</Button>
          <Button :size="ButtonSize.Large" data-nav-focus>Dettagli del gioco</Button>
          <Button :emphasis="Low" :size="ButtonSize.Large" :icon="Ellipsis" label="Altre azioni" />
        </div>
        <span :class="cap"
          >lg 80 · focus: anello 4 px staccato 4 px · Low sola icona in inchiostro</span
        >
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Il tasto dentro il bottone</h3>
    <div :class="line">
      <Button :icon="History" aria-keyshortcuts="F4">Carica <Kbd>F4</Kbd></Button>
      <Button :icon="Save" aria-keyshortcuts="F1">Salva <Kbd>F1</Kbd></Button>
      <Button :emphasis="High" :icon="Play" aria-keyshortcuts="Escape">
        Riprendi il gioco <Kbd :tone="KbdTone.OnAccent">Esc</Kbd>
      </Button>
    </div>
    <span :class="cap">Nel Medium il tasto perde il fondo; nel High è on-accent</span>
  </section>

  <section :class="block">
    <h3 :class="head">Emphasis × Tone</h3>
    <div :class="row">
      <div
        v-for="theme in ['dark', 'light']"
        :key="theme"
        :data-theme="theme"
        class="flex flex-col gap-3 rounded-lg bg-bg p-4 text-ink"
      >
        <div :class="line">
          <Button :emphasis="High" :icon="Play">Riprendi</Button>
          <Button>Carica</Button>
          <Button :emphasis="Low">Annulla</Button>
        </div>
        <div :class="line">
          <Button :emphasis="High" :tone="ButtonTone.Danger" :icon="Trash2">Elimina lo slot</Button>
          <Button :tone="ButtonTone.Danger">Esci senza salvare</Button>
          <Button :emphasis="Low" :tone="ButtonTone.Danger">Togli da questo computer</Button>
        </div>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Contesti · il Medium prende il velo dal contenitore (data-surface)</h3>
    <div :class="row">
      <div :class="ex">
        <div :data-surface="Surface.Overlay" class="flex gap-3 rounded-lg p-4 bg-cover-generated">
          <Button>Carica</Button>
          <Button :icon="Heart">Preferiti</Button>
        </div>
        <span :class="cap">overlay: velo d’inchiostro 10 %, 16 % sotto il puntatore</span>
      </div>
      <div :class="ex">
        <div :data-surface="Surface.Continue" class="flex gap-3 rounded-lg p-4 bg-game-card">
          <Button>Dettagli</Button>
        </div>
        <span :class="cap">continue: velo 12 %</span>
      </div>
      <div :class="ex">
        <div :data-surface="Surface.Hero" class="flex gap-3 rounded-lg p-4 bg-surface">
          <Button>Dettagli</Button>
        </div>
        <span :class="cap">hero: tonale pieno</span>
      </div>
      <div :class="ex">
        <div :data-surface="Surface.CoverTile" class="flex gap-3 rounded-lg p-4 bg-cover-generated">
          <Button :icon="Heart">Preferiti</Button>
        </div>
        <span :class="cap">cover-tile: vetro</span>
      </div>
    </div>
  </section>
</template>
