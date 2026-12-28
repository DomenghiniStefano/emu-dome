<script setup lang="ts">
// Kit «EmptyState» (project/components/EmptyState/preview.html), block by block. The framed one
// also in its `dropping` state, which the preview does not draw.
import { Download, FolderOpen, FolderPlus, Gamepad2, Library, Save } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Card } from '@/design-system/components/card'
import {
  EmptyState,
  EmptyStateShape,
  Illo,
  IlloScene,
  IlloSize,
} from '@/design-system/components/empty-state'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const { High, Low } = ButtonEmphasis
const go = () => {}
const scenes = Object.values(IlloScene)
</script>

<template>
  <section :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <EmptyState
          class="w-lg"
          :icon="Save"
          title="Ancora nessun salvataggio"
          text="Il gioco si salva da solo quando lo chiudi. I salvataggi che importi compaiono qui."
        >
          <template #actions>
            <Button :icon="Library" @click="go">Apri la Libreria</Button>
            <Button :emphasis="Low" :icon="Download" @click="go">Importa un salvataggio…</Button>
          </template>
          <template #foot
            >EmuDome legge i file .sav, .dsv e .duc di DeSmuME e di altri emulatori.</template
          >
        </EmptyState>
        <span :class="cap">Pagina: icona, titolo, testo, azioni</span>
      </div>
      <div v-for="dropping in [false, true]" :key="String(dropping)" :class="ex">
        <EmptyState
          class="w-lg"
          :shape="EmptyStateShape.Framed"
          :dropping="dropping"
          :icon="FolderPlus"
          title="Aggiungi i tuoi giochi"
          text="Scegli una cartella, oppure trascina qui i giochi."
        >
          <template #actions>
            <Button :emphasis="High" :icon="FolderOpen" @click="go">Scegli una cartella…</Button>
          </template>
        </EmptyState>
        <span :class="cap">{{
          dropping ? 'Mentre si trascina sopra' : 'Riquadro che accetta il trascinamento'
        }}</span>
      </div>
      <div :class="ex">
        <Card class="w-xs p-0">
          <EmptyState
            :shape="EmptyStateShape.Compact"
            title="Nessuna impostazione con «crt»"
            text="Prova con un’altra parola."
          />
        </Card>
        <span :class="cap">Compatto, dentro una lista</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="ex" data-density="touch">
      <EmptyState
        class="w-xs"
        :icon="FolderPlus"
        title="Aggiungi i tuoi giochi"
        text="Scegli la cartella dove li tieni."
      >
        <template #actions>
          <Button :emphasis="High" :icon="FolderOpen" @click="go">Scegli una cartella…</Button>
        </template>
      </EmptyState>
      <span :class="cap">Sul telefono: l’azione alla misura del tocco</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="ex" data-layout="tv">
      <EmptyState
        class="w-4xl"
        :icon="Gamepad2"
        title="La libreria è vuota"
        text="Aggiungi i giochi dal computer: Impostazioni › Cartelle dei giochi."
      >
        <template #actions>
          <Button :emphasis="High" @click="go">Apri le impostazioni</Button>
        </template>
      </EmptyState>
      <span :class="cap">In TV i giochi si aggiungono dal computer</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Ridisegno 2 · le 10 illustrazioni (ed-illo, is-live)</h3>
    <div :class="row">
      <div v-for="s in scenes" :key="s" :class="ex">
        <Illo :scene="s" />
        <span :class="cap">ed-illo--{{ s }}</span>
      </div>
    </div>
    <div :class="row">
      <div :class="ex">
        <Illo :scene="IlloScene.Saves" :size="IlloSize.Small" />
        <span :class="cap">--sm, quieta</span>
      </div>
      <div :class="ex">
        <Illo :scene="IlloScene.Saves" still />
        <span :class="cap">is-still</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Ridisegno 2 · stati vuoti illustrati</h3>
    <div :class="row">
      <div :class="ex">
        <EmptyState
          class="w-lg"
          :illo="IlloScene.Saves"
          :illo-size="IlloSize.Xl"
          title="Ancora nessun salvataggio"
          text="Il gioco si salva da solo mentre giochi."
        >
          <template #actions>
            <Button :icon="Library" @click="go">Apri la Libreria</Button>
          </template>
          <template #foot
            >EmuDome legge i file .sav, .dsv e .duc di DeSmuME e di altri emulatori.</template
          >
        </EmptyState>
        <span :class="cap">Pagina, --xl: unico contenuto della pagina (a08-004)</span>
      </div>
      <div :class="ex">
        <EmptyState
          class="w-lg"
          :shape="EmptyStateShape.Framed"
          dropping
          :illo="IlloScene.Drop"
          :illo-size="IlloSize.Xl"
          title="Lascia qui i giochi"
        />
        <span :class="cap">Riquadro, is-drop (a02-018)</span>
      </div>
      <div :class="ex">
        <Card class="w-xs p-0">
          <EmptyState
            :shape="EmptyStateShape.Compact"
            :illo="IlloScene.Cheats"
            title="Nessun trucco"
            text="Aggiungi un codice per questo gioco."
          >
            <template #actions>
              <Button :icon="Download" @click="go">Aggiungi un codice</Button>
            </template>
          </EmptyState>
        </Card>
        <span :class="cap">Compatto: titolo 18/600, testo 14, azioni ammesse (a03-102)</span>
      </div>
      <div :class="ex">
        <Card class="w-xs p-0">
          <EmptyState
            :shape="EmptyStateShape.Compact"
            :illo="IlloScene.Notifications"
            :illo-size="IlloSize.Large"
            title="Nessuna notifica"
            text="Qui compaiono gli avvisi di EmuDome."
          />
        </Card>
        <span :class="cap">Compatto con --lg (a13-007)</span>
      </div>
      <div :class="ex">
        <EmptyState
          class="w-lg"
          :illo="IlloScene.Cloud"
          :illo-size="IlloSize.Xl"
          title="Nessun gioco su Drive"
          text="I giochi che carichi compaiono qui."
        >
          <template #list><Card class="p-4">ed-empty__list</Card></template>
          <template #actions>
            <Button :icon="FolderOpen" @click="go">Scegli i giochi</Button>
          </template>
        </EmptyState>
        <span :class="cap">Con ed-empty__list prima delle azioni (a02-012)</span>
      </div>
    </div>
  </section>
</template>
