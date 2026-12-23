<script setup lang="ts">
// Kit «PageStates» (project/components/PageStates/preview.html): the states a page goes through,
// made of Banner, Progress and EmptyState (PageStates is their column): the library's scan, its
// summary, an unreachable folder, a narrow column, an empty library, the saves' notices and an
// empty saves page. The scan's summary has no success tone in DS v2's Banner: neutral with
// the circle-check icon (report, «Card vs Kit»). Each sample only at its own density. The texts are the card's.
import { CircleCheck, Download, FolderOpen, File, Library, Save, Search } from '@lucide/vue'
import { Banner, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { PageStates } from '@/design-system/components/page-states'
import { Progress } from '@/design-system/components/progress'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const size = (w: number) => ({ width: `${w}px` })
const go = () => {}
const SCAN = 'Ricerca dei giochi in corso'
const UNREACHABLE = 'Una cartella dei giochi non è raggiungibile'
const BY_CONSOLE = '612 Game Boy Advance · 251 Nintendo DS · 23 Nintendo 3DS · 398 Game Boy e Color'
</script>

<template>
  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Libreria · Scrivania · sopra la griglia</h3>
    <div :class="row">
      <div :class="ex">
        <PageStates :style="size(720)">
          <Banner :title="SCAN" :icon="Search"><Progress :label="SCAN" /></Banner>
          <Banner :title="SCAN" :icon="Search">
            <Progress :label="SCAN" detail="Ancora nessun gioco trovato" />
          </Banner>
          <Banner :title="SCAN" :icon="Search"
            ><Progress :label="SCAN" detail="1284 giochi trovati"
          /></Banner>
        </PageStates>
        <span :class="cap"
          >Ricerca in corso: Banner neutro con il Progress senza durata; il conteggio quando
          c’è</span
        >
      </div>
      <div :class="ex">
        <PageStates :style="size(720)">
          <Banner :icon="CircleCheck" title="1 gioco aggiunto" closable @close="go">
            1 Game Boy Advance
          </Banner>
          <Banner :icon="CircleCheck" title="1284 giochi aggiunti" closable @close="go">
            {{ BY_CONSOLE }}
          </Banner>
        </PageStates>
        <span :class="cap"
          >Finita la ricerca: Banner di riuscita con quanti per console; si chiude con ×</span
        >
      </div>
      <div :class="ex">
        <PageStates :style="size(720)">
          <Banner :tone="BannerTone.Warning" :title="UNREACHABLE">
            La cartella E:/Giochi non è raggiungibile: forse il disco è scollegato. Il gioco che
            contiene resta in libreria, ma non si avvia.
            <template #actions>
              <Button :size="ButtonSize.Small" :icon="FolderOpen" @click="go"
                >Scegli un’altra cartella</Button
              >
            </template>
          </Banner>
          <Banner :tone="BannerTone.Warning" :title="UNREACHABLE">
            La cartella //nas-salotto/condivisa/Emulazione/Nintendo DS/Collezione completa (Europa)
            non è raggiungibile: forse il disco è scollegato. I 312 giochi che contiene restano in
            libreria, ma non si avviano.
            <template #actions>
              <Button :size="ButtonSize.Small" :icon="FolderOpen" @click="go"
                >Scegli un’altra cartella</Button
              >
            </template>
          </Banner>
        </PageStates>
        <span :class="cap"
          >Cartella non raggiungibile: Banner Avviso; il percorso intero va a capo; il numero dei
          giochi</span
        >
      </div>
      <div :class="ex">
        <PageStates :style="size(260)">
          <Banner :title="SCAN" :icon="Search"
            ><Progress :label="SCAN" detail="1284 giochi trovati"
          /></Banner>
          <Banner :tone="BannerTone.Warning" :title="UNREACHABLE">
            La cartella E:/Giochi/GBA non è raggiungibile: forse il disco è scollegato. I 4 giochi
            che contiene restano in libreria, ma non si avviano.
            <template #actions>
              <Button :size="ButtonSize.Small" :icon="FolderOpen" @click="go"
                >Scegli un’altra cartella</Button
              >
            </template>
          </Banner>
        </PageStates>
        <span :class="cap">Stretto (260): l’azione va sotto il testo</span>
      </div>
    </div>
    <h3 :class="head">Libreria · Scrivania · libreria vuota</h3>
    <div :class="row">
      <div :class="ex" :style="size(560)">
        <EmptyState
          :shape="EmptyStateShape.Framed"
          :icon="Library"
          title="Aggiungi i tuoi giochi"
          text="Scegli la cartella dove tieni i tuoi giochi Game Boy, Game Boy Advance, Nintendo DS e Nintendo 3DS, oppure trascinali qui."
        >
          <template #actions>
            <Button :emphasis="ButtonEmphasis.High" :icon="FolderOpen" @click="go"
              >Scegli una cartella…</Button
            >
            <Button :icon="File" @click="go">Apri un file…</Button>
          </template>
        </EmptyState>
        <span :class="cap">EmptyState che accetta il trascinamento</span>
      </div>
      <div :class="ex" :style="size(560)">
        <EmptyState
          :shape="EmptyStateShape.Framed"
          :icon="Library"
          title="Aggiungi i tuoi giochi"
          text="Scegli la cartella dove tieni i tuoi giochi Game Boy, Game Boy Advance, Nintendo DS e Nintendo 3DS, oppure trascinali qui."
        >
          <template #actions>
            <Button :emphasis="ButtonEmphasis.High" :icon="FolderOpen" @click="go"
              >Scegli una cartella…</Button
            >
            <Button :icon="File" @click="go">Apri un file…</Button>
          </template>
          <template #foot>
            <FieldNote :tone="NoteTone.Warning"
              >La cartella D:/Giochi non si può leggere. Controlla i permessi e riprova.</FieldNote
            >
          </template>
        </EmptyState>
        <span :class="cap">La cartella scelta non si legge: l’avviso sotto le azioni</span>
      </div>
    </div>
    <h3 :class="head">Salvataggi · Scrivania · avvisi e nessun salvataggio</h3>
    <div :class="row">
      <div :class="ex">
        <Banner :tone="BannerTone.Warning" :style="size(560)">
          Il salvataggio del gioco non si leggeva ed è stato messo da parte
          (pocket-quest.sav.broken-2026-11-22). Ripristina un backup qui sotto.
        </Banner>
        <span :class="cap">Il salvataggio del gioco messo da parte</span>
      </div>
      <div :class="ex">
        <Banner :tone="BannerTone.Warning" :style="size(420)">
          Il salvataggio attuale (Oggi, 18:32) viene sostituito e resta tra i backup.
        </Banner>
        <span :class="cap">Un import sostituisce il salvataggio del gioco</span>
      </div>
      <div :class="ex" :style="size(640)">
        <EmptyState
          :icon="Save"
          title="Ancora nessun salvataggio"
          text="EmuDome salva in automatico ogni 5 minuti e quando chiudi il gioco. I salvataggi rapidi li fai dal menu rapido o con L3 R insieme."
        >
          <template #actions>
            <Button :icon="Library" @click="go">Apri la libreria</Button>
            <Button :emphasis="ButtonEmphasis.Low" :icon="Download" @click="go"
              >Importa un salvataggio…</Button
            >
          </template>
          <template #foot>Anche da DeSmuME e da altri emulatori: .sav, .dsv, .duc</template>
        </EmptyState>
        <span :class="cap">Salvataggio rapido automatico ogni 5 minuti (predefinito)</span>
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Touch" :class="block">
    <h3 :class="head">Libreria · Telefono · data-density="touch"</h3>
    <div :class="ex">
      <PageStates :style="size(360)">
        <Banner :title="SCAN" :icon="Search"
          ><Progress :label="SCAN" detail="1284 giochi trovati"
        /></Banner>
        <Banner :tone="BannerTone.Warning" :title="UNREACHABLE">
          La cartella /storage/1A2B-3C4D/Giochi non è raggiungibile: forse il disco è scollegato. Il
          gioco che contiene resta in libreria, ma non si avvia.
          <template #actions>
            <Button :size="ButtonSize.Small" :icon="FolderOpen" @click="go"
              >Scegli un’altra cartella</Button
            >
          </template>
        </Banner>
      </PageStates>
      <span :class="cap">Padding 16, l’azione sotto il testo</span>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Tv" :class="block">
    <h3 :class="head">Libreria · TV · data-layout="tv"</h3>
    <div :class="ex">
      <PageStates :style="size(1100)">
        <Banner :icon="CircleCheck" title="1284 giochi aggiunti" closable @close="go">
          {{ BY_CONSOLE }}
        </Banner>
      </PageStates>
      <span :class="cap">Misure TV; il × si raggiunge col focus come ogni bottone</span>
    </div>
  </section>
</template>
