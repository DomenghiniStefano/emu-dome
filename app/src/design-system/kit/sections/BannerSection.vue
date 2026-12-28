<script setup lang="ts">
// Kit «Banner» (project/components/Banner/preview.html), block by block: the tones, the stack, the
// status card. The preview's success banner is left out: DS v2 says a success is a Snackbar.
import { reactive } from 'vue'
import { CircleCheck, RefreshCw } from '@lucide/vue'
import { Banner, BannerLayout, BannerStack, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Progress } from '@/design-system/components/progress'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const frame = 'w-sm rounded-lg bg-bg p-4 text-ink'
const { Small } = ButtonSize
const { High, Low } = ButtonEmphasis
const go = () => {}
// The two banners with a «×» close for real (the caller removes a Banner), as kit-nav.mjs checks.
const shown = reactive({ danger: true, neutral: true })

const notices = [
  {
    key: 'skipped',
    tone: BannerTone.Warning,
    at: 2,
    title: '2 file saltati',
    text: 'Sono giochi Nintendo 3DS criptati: EmuDome non li può aprire.',
  },
  {
    key: 'folder',
    tone: BannerTone.Warning,
    at: 1,
    title: 'Una cartella dei giochi non è raggiungibile',
    text: 'I suoi giochi restano nella lista, spenti.',
  },
  {
    key: 'news',
    tone: BannerTone.Neutral,
    at: 3,
    title: 'È disponibile EmuDome 0.0.29',
    text: 'Si installa alla prossima chiusura.',
  },
]
</script>

<template>
  <section :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="[ex, 'w-sm']">
        <Banner :tone="BannerTone.Warning" title="Una cartella dei giochi non è raggiungibile">
          D:/Giochi è su un disco scollegato. Ricollegalo o scegli un’altra cartella.
          <template #actions>
            <Button :size="Small" @click="go">Riprova</Button>
            <Button :size="Small" :emphasis="Low" @click="go">Scegli un’altra cartella</Button>
          </template>
        </Banner>
        <span :class="cap">Avviso, con le azioni</span>
      </div>
      <div :class="[ex, 'w-sm']">
        <Banner
          v-if="shown.danger"
          :tone="BannerTone.Danger"
          title="Il salvataggio non si può leggere"
          closable
          @close="shown.danger = false"
        >
          Il file è danneggiato. Puoi ripartire dall’ultimo salvataggio rapido.
          <template #actions>
            <Button :size="Small" @click="go">Usa lo slot 3</Button>
          </template>
        </Banner>
        <span :class="cap">Errore</span>
      </div>
      <div :class="[ex, 'w-sm']">
        <Banner
          v-if="shown.neutral"
          title="Caricato lo slot 2"
          closable
          @close="shown.neutral = false"
        >
          Le modifiche dopo il salvataggio sono andate perse.
          <template #actions>
            <Button :size="Small" :emphasis="Low" @click="go">Annulla</Button>
          </template>
        </Banner>
        <span :class="cap">Neutro: informazione</span>
      </div>
      <div :class="[ex, 'w-lg']">
        <Banner :layout="BannerLayout.Inline" title="Copia su Google Drive in pausa">
          <template #actions>
            <Button :size="Small" :emphasis="Low" @click="go">Riprendi</Button>
          </template>
        </Banner>
        <span :class="cap">In una riga</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Ridisegno 2 · chiudibili, in riga, piede</h3>
    <div :class="row">
      <div :class="[ex, 'w-lg']">
        <Banner
          :tone="BannerTone.Warning"
          :layout="BannerLayout.Inline"
          title="Copia su Google Drive in pausa"
          closable
          @close="go"
        >
          Si riprende quando torna la connessione.
          <template #actions>
            <Button :size="Small" :emphasis="Low" @click="go">Riprendi</Button>
          </template>
        </Banner>
        <span :class="cap"
          >ed-banner--inline: l’azione nella riga del titolo prima della ×, il testo sotto (sul
          telefono in colonna); × ed-banner__close 36 · 44 · controllo TV, ink, «Chiudi
          l’avviso»</span
        >
      </div>
      <div :class="[ex, 'w-sm']">
        <Banner :icon="CircleCheck" title="Google Drive">
          Le copie dei salvataggi sono su Drive.
          <template #foot>
            <span>Account Google collegato</span>
            <Button :size="Small" :emphasis="Low" @click="go">Esci</Button>
          </template>
        </Banner>
        <span :class="cap">ed-banner__foot: la riga «Account Google collegato · Esci»</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="ex" data-density="touch">
      <div :class="frame">
        <Banner :tone="BannerTone.Warning" title="Cartella non raggiungibile">
          Ricollega il disco o scegli un’altra cartella.
          <template #actions>
            <Button :size="Small" @click="go">Riprova</Button>
          </template>
        </Banner>
      </div>
      <span :class="cap">Padding 16, azioni sotto il testo</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="[ex, 'w-4xl']" data-layout="tv">
      <Banner :tone="BannerTone.Warning" title="Una cartella dei giochi non è raggiungibile">
        Ricollega il disco o scegli un’altra cartella dalle Impostazioni.
      </Banner>
      <span :class="cap">Padding 24</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">La pila · data-density="touch"</h3>
    <div :class="row" data-density="touch">
      <div v-for="theme in ['dark', 'light']" :key="theme" :data-theme="theme" :class="frame">
        <BannerStack :items="notices">
          <template #default="{ item }">
            <Banner :tone="item.tone" :title="item.title">{{ item.text }}</Banner>
          </template>
        </BannerStack>
      </div>
    </div>
    <span :class="cap"
      >Al massimo due Banner visibili, il più grave sopra (a parità il più recente); dal terzo la
      riga «N altri avvisi», che li mostra tutti</span
    >
  </section>

  <section :class="block">
    <h3 :class="head">Scheda di stato</h3>
    <div :class="row">
      <div :class="ex" data-density="touch">
        <div :class="frame">
          <Banner :layout="BannerLayout.Status" :icon="CircleCheck" title="Tutto è sincronizzato">
            <template #meta>Ultima sincronizzazione: oggi, 11:06</template>
            <template #meter>
              <Progress
                label="Spazio su Google Drive"
                :value="37"
                detail="9,4 GB liberi di 15 GB"
              />
            </template>
            <template #actions>
              <Button block :icon="RefreshCw" @click="go">Sincronizza ora</Button>
            </template>
          </Banner>
        </div>
        <span :class="cap">Telefono · neutro, Medium a tutta larghezza</span>
      </div>
      <div :class="[ex, 'w-4xl']">
        <Banner
          :layout="BannerLayout.Status"
          :tone="BannerTone.Warning"
          title="Due versioni dello stesso salvataggio"
        >
          <template #meta>Ultima sincronizzazione: ieri, 22:40</template>
          <template #meter>
            <Progress label="Spazio su Google Drive" :value="37" detail="9,4 GB liberi di 15 GB" />
          </template>
          <template #actions>
            <Button :size="Small" :emphasis="High" @click="go">Scegli la versione</Button>
            <Button :size="Small" :emphasis="Low" :icon="RefreshCw" @click="go"
              >Sincronizza ora</Button
            >
          </template>
        </Banner>
        <span :class="cap">Scrivania · Avviso, High + Low a destra</span>
      </div>
      <!-- Ridisegno 23: the title slot (a hidden state word) and the text under the title. -->
      <div :class="[ex, 'w-4xl']">
        <Banner :layout="BannerLayout.Status" :tone="BannerTone.Warning">
          <template #title
            ><span class="sr-only">Da controllare: </span>L’accesso a Google è scaduto</template
          >
          I tuoi file non sono cambiati.
          <template #meta>Ultima sincronizzazione: oggi, 11:06</template>
          <template #meter>
            <Progress label="Spazio su Google Drive" :value="37" detail="9,4 GB liberi di 15 GB" />
          </template>
          <template #actions>
            <Button :size="Small" :emphasis="High" @click="go">Accedi di nuovo con Google</Button>
          </template>
        </Banner>
        <span :class="cap">Scrivania · Avviso con testo (E08)</span>
      </div>
    </div>
  </section>
</template>
