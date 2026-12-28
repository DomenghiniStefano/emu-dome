<script setup lang="ts">
// Kit «Snackbar» (project/components/Snackbar/preview.html), each sample only at its own density:
// the places (phone, desktop, over the game), the error that stays in the three themes, TV, the
// phone on its side, an outcome in progress and a Kbd over the game. Drawn at rest in frames that
// stand where the host would put them; the last block is a live SnackbarHost with its queue.
import { ref } from 'vue'
import { Button } from '@/design-system/components/button'
import { Kbd } from '@/design-system/components/kbd'
import {
  Snackbar,
  SnackbarHost,
  SnackbarHostForm,
  SnackbarTone,
} from '@/design-system/components/snackbar'
import { KitDensity, upright, useKit } from '@/design-system/kit/kitState'

const kit = useKit()

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const note = 'm-0 text-caption text-ink-muted'
const stage =
  'relative isolate flex-none overflow-hidden rounded-lg border border-outline-variant bg-bg'
const game = 'relative isolate flex-none overflow-hidden rounded-lg bg-surface-highest'
const themed = 'rounded-lg bg-bg p-4 text-ink'
const phoneAt = 'absolute inset-x-4 bottom-(--d-snack-bottom) flex justify-center'
const deskAt = 'absolute inset-x-0 bottom-6 flex justify-center'
const gameAt = 'absolute inset-x-4 top-4 flex justify-center'
const landAt =
  'absolute right-4 bottom-(--d-snack-land-bottom) left-snackbar-land-left flex justify-center'
const tvAt = 'absolute inset-x-0 bottom-10 flex justify-center'
const size = (w: number, h?: number) => ({ width: `${w}px`, height: h ? `${h}px` : undefined })
const go = () => {}
const undo = { label: 'Annulla', run: go }
const show = { label: 'Mostra', run: go }
const retry = { label: 'Riprova', run: go }

const host = ref<InstanceType<typeof SnackbarHost> | null>(null)
let n = 0
function queue() {
  n += 1
  host.value?.show({ text: `Slot ${n} eliminato`, action: undo })
  host.value?.show({ key: 'scan', text: `${n + 2} giochi aggiunti` })
}
</script>

<template>
  <p :class="note">
    Ogni esempio solo nella sua densità: scrivania, telefono (touch) o TV, da scegliere in alto.
  </p>

  <template v-if="kit.density === KitDensity.Touch">
    <section v-if="upright(kit)" :class="block">
      <h3 :class="head">Le posizioni · telefono</h3>
      <div :class="row">
        <div :class="ex">
          <div :class="stage" :style="size(360, 520)">
            <div :class="phoneAt">
              <Snackbar text="Slot 2 eliminato" :action="undo" :form="SnackbarHostForm.Phone" />
            </div>
          </div>
          <span :class="cap"
            >Telefono: 8 px sopra la barra delle sezioni, a tutta larghezza; 8 s con l’azione.</span
          >
        </div>
        <div :class="ex">
          <div :class="game" :style="size(360, 520)">
            <div :class="gameAt">
              <Snackbar text="Caricato lo slot 2" :action="undo" :form="SnackbarHostForm.Game" />
            </div>
          </div>
          <span :class="cap">Sopra il gioco: in alto, pillola su una riga.</span>
        </div>
      </div>
    </section>
    <section :class="block">
      <h3 :class="head">DS v2.1 · Orizzontale, Kbd, esito in corso</h3>
      <div :class="row">
        <div :class="ex">
          <div :class="stage" :style="size(852, 200)">
            <div :class="landAt">
              <Snackbar
                text="Controller collegato: GamePad Ultra 2C"
                :form="SnackbarHostForm.PhoneLand"
              />
            </div>
          </div>
          <span :class="cap">--phone-land · a destra della colonna, max 480</span>
        </div>
        <div :class="ex">
          <div :class="game" :style="size(420, 200)">
            <div :class="gameAt">
              <Snackbar
                text="Salvataggio in corso · non spegnere"
                busy
                :form="SnackbarHostForm.Game"
              />
            </div>
          </div>
          <div :class="game" :style="size(420, 100)">
            <div :class="gameAt">
              <Snackbar :form="SnackbarHostForm.Game"><Kbd>Home</Kbd> per il menu rapido</Snackbar>
            </div>
          </div>
          <span :class="cap">In gioco · rotella e Kbd sul fondo inverso</span>
        </div>
      </div>
    </section>
  </template>

  <template v-if="kit.density === KitDensity.Desktop">
    <section :class="block">
      <h3 :class="head">Le posizioni · scrivania</h3>
      <div :class="ex">
        <div :class="stage" :style="size(620, 520)">
          <div :class="deskAt">
            <Snackbar text="3 giochi aggiunti" :action="show" :form="SnackbarHostForm.Desk" />
          </div>
        </div>
        <span :class="cap">Scrivania: in basso al centro della pagina, larga 344–560.</span>
      </div>
      <div :class="ex">
        <div :class="stage" :style="size(760, 520)">
          <div :class="deskAt">
            <Snackbar
              text="Le copertine dei 12 giochi aggiunti sono pronte nella libreria e su Google Drive"
              :action="undo"
              :form="SnackbarHostForm.Desk"
            />
          </div>
        </div>
        <span :class="cap"
          >Ridisegno 2: fino a 560, testo a capo bilanciato; 8 s con «Annulla», 4 s senza; la nuova
          sostituisce la vecchia; scura anche nel tema chiaro</span
        >
      </div>
    </section>
    <section :class="block">
      <h3 :class="head">Errore che resta, nei tre temi</h3>
      <div :class="row">
        <div
          v-for="theme in ['dark', 'black', 'light']"
          :key="theme"
          :data-theme="theme"
          :style="size(420)"
          :class="themed"
        >
          <Snackbar
            text="Sincronizzazione non riuscita"
            :tone="SnackbarTone.Error"
            :action="retry"
            :form="SnackbarHostForm.Desk"
          />
        </div>
      </div>
      <span :class="cap">Fondo surface-inverse, testo ink-inverse, azione inverse-accent.</span>
    </section>
    <section :class="block">
      <h3 :class="head">Dal vivo · la coda</h3>
      <div :class="ex">
        <div :class="stage" :style="size(620, 240)">
          <SnackbarHost ref="host" :form="SnackbarHostForm.Desk" />
        </div>
        <Button @click="queue">Mostra due esiti</Button>
        <span :class="cap"
          >Una alla volta: la seconda aspetta; 8 s con l’azione, ferma al passaggio e al focus</span
        >
      </div>
    </section>
  </template>

  <section v-if="kit.density === KitDensity.Tv" :class="block">
    <h3 :class="head">TV</h3>
    <div :class="stage" :style="size(960, 300)">
      <div :class="tvAt">
        <Snackbar text="Controller collegato" :form="SnackbarHostForm.Tv" />
      </div>
    </div>
    <span :class="cap"
      >In basso al centro dentro l’area sicura, sopra la ButtonBar; non prende il focus, nessuna
      azione.</span
    >
    <!-- Ridisegno 17: `lasting`, the Drive push after a game (r04-g14-invio-a-google-drive). -->
    <div :class="stage" :style="size(960, 300)">
      <div :class="tvAt">
        <Snackbar
          text="Salvataggi non caricati · Nessuna connessione. Premi Riprova quando torni online."
          :tone="SnackbarTone.Error"
          :action="retry"
          :form="SnackbarHostForm.Tv"
          lasting
        />
      </div>
    </div>
    <span :class="cap"
      >lasting (l’invio a Drive dopo un gioco): resta finché la chiudi, Riprova e la × anche in TV,
      raggiungibili col controller; nessun role="alert" (parla l’host)</span
    >
  </section>
  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">lasting · di nuovo in corso</h3>
    <div :class="stage" :style="size(720, 160)">
      <div :class="deskAt">
        <Snackbar
          text="Invio dei salvataggi a Google Drive · 3,2 MB di 19 MB"
          busy
          :action="{ ...retry, busy: true }"
          :form="SnackbarHostForm.Desk"
          lasting
        />
      </div>
    </div>
    <span :class="cap">Dopo Riprova: la rotella, Riprova che gira e la × per chiuderla</span>
  </section>
</template>
