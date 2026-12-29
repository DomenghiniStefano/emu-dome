<script setup lang="ts">
// Kit «Dialog» (project/components/Dialog/preview.html), block by block, drawn at rest (DialogPanel,
// the Dialog's panel without its portal), each sample only at its own density: the desktop's
// questions, confirmations, errors and image choice; the phone's sheet (upright and on its side)
// and its image choice; the TV panel, with a body and the image choice. The covers are plain
// tonal stand-ins (GameCover is another card). Hover cannot be drawn at rest; the focus shows with
// `?nav` (the elements the card draws focused are marked once mounted).
import { computed, ref } from 'vue'
import { Play, RotateCcw, Trash2, X } from '@lucide/vue'
import {
  Dialog,
  DialogPanel,
  DialogForm,
  DialogSize,
  DialogTone,
  ImagePick,
  ImagePickAdd,
  ImagePickOption,
  type DialogAction,
} from '@/design-system/components/dialog'
import { DIALOG_FILE, DIALOG_PATH, DIALOG_TEXT } from '@/design-system/components/dialog/variants'
import { Button, ButtonEmphasis, ButtonTone } from '@/design-system/components/button'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { List, ListItem } from '@/design-system/components/list'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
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
const scrim = 'absolute inset-0 grid place-items-center bg-scrim p-6 backdrop-blur-dim'
const sheet = 'absolute inset-0 flex items-end bg-scrim backdrop-blur-veil'
const sheetCentre = 'absolute inset-0 grid place-items-center bg-scrim p-4 backdrop-blur-veil'
/** UX 57: the phone on its side, the panel held to the stage's height (the app's is the window's). */
const sideFit = `${sheetCentre} grid-rows-1`
const fitStage = 'max-h-full'
const cover = 'flex size-full items-end bg-tonal p-1.5 text-caption text-ink'
const size = (w: number, h?: number) => ({ width: `${w}px`, height: h ? `${h}px` : undefined })

const go = () => {}
const { High, Medium, Low } = ButtonEmphasis
const act = (label: string, emphasis: ButtonEmphasis, more: Partial<DialogAction> = {}) => ({
  label,
  emphasis,
  run: go,
  ...more,
})
// The card's destructive actions are `ed-btn--danger` with no emphasis class: bundle.css draws them
// `danger-container` (the Medium·Danger look), not the README's High·Danger fill.
const danger = { tone: ButtonTone.Danger, loses: true }

const resume = [act('Ricomincia', Medium), act('Riprendi', High, { icon: Play })]
const resumeOff = [
  act('Apri le Impostazioni', Medium),
  act('Riprendi', High, { icon: Play, disabled: true }),
]
const remove = [act('Annulla', Low), act('Elimina lo slot', Medium, { icon: Trash2, ...danger })]
const slow = [act('Chiudi senza salvare', Medium, { icon: X, ...danger }), act('Aspetta', Medium)]
const backup = [act('Gioca senza salvataggio', Medium), act('Usa il backup', High)]
const noBackup = [act('Torna alla libreria', Low), act('Gioca da capo', High)]
const stopped = [act('Torna alla libreria', Low), act('Riprova', High, { icon: RotateCcw })]
const failed = [act('Chiudi senza salvare', Medium, { icon: X, ...danger })]
const unsaved = [act('Chiudi senza salvare', Medium, danger), act('Salva e chiudi', High)]
const autosave = [act('Torna alla libreria', Low), act('Riprendi dal salvataggio automatico', High)]
const coverActs = [act('Annulla', Low), act('Usa questa copertina', High)]
// Ridisegno 2 · 02: the basic Dialog's text actions, the full-screen one's small High.
const dangerInk = { tone: ButtonTone.DangerInk, loses: true }
const restart = [act('Annulla', Low), act('Riavvia', Low, dangerInk)]
const clearAll = [act('Annulla', Low), act('Elimina tutte le notifiche', Low, dangerInk)]
const addCode = [act('Aggiungi', High, { disabled: true })]
const phoneish = computed(() => kit.density === KitDensity.Touch)

const live = ref(false)
const liveActs = remove.map(a => ({ ...a, run: () => (live.value = false) }))
const sort = ref('recent')
const pick = ref('mine')
const pickOne = ref('generated')
const images = [
  { value: 'icon', caption: 'Icona del gioco' },
  { value: 'shot1', caption: 'Screenshot', detail: '12 nov, 18:18' },
  { value: 'shot2', caption: 'Screenshot', detail: '3 nov, 21:40' },
  { value: 'mine', caption: 'La tua immagine' },
  { value: 'generated', caption: 'Generata' },
]

/** The card draws this element focused (`is-focus`): marked once mounted, shown with `?nav`. */
function focusOn(root: unknown, selector: string) {
  if (root instanceof HTMLElement) root.querySelector(selector)?.setAttribute('data-nav-focus', '')
}
</script>

<template>
  <p :class="note">
    Ogni esempio solo nella sua densità: scrivania, telefono (touch) o TV, da scegliere in alto.
  </p>

  <section :class="block">
    <h3 :class="head">Ridisegno 2 · forme del Dialog</h3>
    <div :class="row">
      <div :ref="el => focusOn(el, '[data-dialog-initial]')" :class="ex">
        <div :class="stage" :style="phoneish ? size(360, 640) : size(960, 360)">
          <div :class="sheetCentre">
            <DialogPanel
              title="Riavviare il gioco?"
              text="Il gioco riparte dall’inizio. Perdi i progressi dall’ultimo salvataggio."
              :form="DialogForm.Basic"
              :actions="restart"
              @exit="go"
            />
          </div>
        </div>
        <span :class="cap"
          >ed-dialog--basic (a06-017/018): centrato anche sul telefono, max 400 · 560 · 880, raggio
          28, azioni testuali a destra, conferma per ultima in danger-ink; focus sull’alternativa
          sicura</span
        >
      </div>
      <div :class="ex">
        <div :class="stage" :style="phoneish ? size(360, 640) : size(960, 360)">
          <div :class="sheetCentre">
            <DialogPanel
              title="Eliminare tutte le notifiche?"
              text="Le notifiche si cancellano da questo dispositivo."
              :form="DialogForm.Basic"
              stack
              :actions="clearAll"
              @exit="go"
            />
          </div>
        </div>
        <span :class="cap">ed-dialog__foot--stack: in colonna a destra, la conferma in alto</span>
      </div>
      <div :class="ex">
        <div :class="stage" :style="phoneish ? size(360, 640) : size(1000, 520)">
          <div :class="phoneish ? 'absolute inset-0 flex' : scrim">
            <DialogPanel
              title="Aggiungi un codice"
              meta="Pocket Quest Advance · Game Boy Advance"
              :form="DialogForm.Fullscreen"
              :actions="addCode"
              note="Scrivi il nome e il codice."
              @exit="go"
            >
              <p :class="DIALOG_TEXT">Il corpo: i campi del codice.</p>
            </DialogPanel>
          </div>
        </div>
        <span :class="cap"
          >ed-dialog--fullscreen (a03-103): testata 56, × «Annulla» a sinistra, titolo, «Aggiungi»
          High piccola a destra, spenta finché manca un dato; nessun piede</span
        >
      </div>
      <div v-if="phoneish" :class="ex">
        <div :class="stage" :style="size(360, 640)">
          <div :class="sheet">
            <DialogPanel title="Scegli un gioco" drag @exit="go">
              <List>
                <ListItem title="Pocket Quest Advance" />
                <ListItem title="Mountain Ranger 3D" />
              </List>
            </DialogPanel>
          </div>
        </div>
        <span :class="cap"
          >ed-dialog--drag: maniglia 32×4 a 8 dal bordo, spazio in alto 24 + 12; si trascina a tutta
          altezza e indietro. Senza drag nessuna maniglia</span
        >
      </div>
    </div>
  </section>

  <template v-if="kit.density === KitDensity.Desktop">
    <section :class="block">
      <h3 :class="head">Scrivania · domande</h3>
      <div :class="row">
        <div :class="ex">
          <DialogPanel
            title="Riprendere Pocket Quest Advance?"
            text="Ultima partita: Oggi, 18:18. Puoi anche ricominciare dal salvataggio del gioco."
            :actions="resume"
            @exit="go"
          />
          <span :class="cap">Neutro: una sola Principale, a destra; Esc torna alla libreria</span>
        </div>
        <div :ref="el => focusOn(el, 'button:nth-last-of-type(2)')" :class="ex">
          <DialogPanel
            title="Riprendere Mountain Ranger 3D?"
            text="Ultima partita: Ieri, 22:40."
            :actions="resumeOff"
            note="Il core del 3DS non si carica: reinstallalo dalle Impostazioni."
            :note-tone="NoteTone.Warning"
            @exit="go"
          />
          <span :class="cap"
            >Riprendi spento: il perché sopra le azioni, focus sulla prima azione disponibile</span
          >
        </div>
      </div>
    </section>

    <section :class="block">
      <h3 :class="head">Scrivania · conferme e avvisi</h3>
      <div :class="row">
        <div :class="ex">
          <DialogPanel
            title="Eliminare lo slot 3?"
            text="Il salvataggio (Ieri, 21:04) si cancella da questo computer e da Google Drive. Non si può annullare."
            :tone="DialogTone.Danger"
            :icon="false"
            :actions="remove"
            @exit="go"
          />
          <span :class="cap"
            >Conferma che distrugge: «Annulla» Discreto, l’azione Pericolo; niente icona, il cestino
            è nel bottone</span
          >
        </div>
        <div :ref="el => focusOn(el, '[data-dialog-initial]')" :class="ex">
          <DialogPanel
            title="Il salvataggio è lento"
            text="Aspetta che finisca. Se chiudi ora perdi i progressi dall’ultimo salvataggio."
            :tone="DialogTone.Warning"
            :actions="slow"
            @exit="go"
          />
          <span :class="cap"
            >Avviso: Esc vale «Aspetta», il focus parte da lì; chi perde i progressi è
            Pericolo</span
          >
        </div>
      </div>
    </section>

    <section :class="block">
      <h3 :class="head">Scrivania · errori del gioco</h3>
      <div :class="row">
        <div :class="ex">
          <DialogPanel
            title="Il salvataggio non si può leggere"
            text="Il file è danneggiato. C’è un backup (Ieri, 21:04)."
            :tone="DialogTone.Danger"
            locked
            :actions="backup"
          />
          <span :class="cap">Senza uscita sicura: non si chiude con Esc né col velo, niente ×</span>
        </div>
        <div :class="ex">
          <DialogPanel
            title="Il salvataggio non si può leggere"
            text="Il file è danneggiato e non ci sono backup. Il file rovinato resta nella cartella dei salvataggi."
            :tone="DialogTone.Danger"
            :actions="noBackup"
            @exit="go"
          />
          <span :class="cap">Senza backup: Esc torna alla libreria</span>
        </div>
        <div :class="ex">
          <DialogPanel
            title="L’emulatore si è fermato"
            text="Il core del Game Boy Advance non risponde più. I progressi dall’ultimo salvataggio non ci sono."
            :tone="DialogTone.Danger"
            :actions="stopped"
            @exit="go"
          />
          <span :class="cap"
            >Errore con un rimedio: «Riprova» è la Principale, Esc torna alla libreria</span
          >
        </div>
        <div :ref="el => focusOn(el, '[data-dialog-initial]')" :class="ex">
          <DialogPanel
            title="I progressi non sono stati salvati"
            text="Il disco è pieno: il file del salvataggio non si può scrivere. Se chiudi ora perdi i progressi dall’ultimo salvataggio."
            :tone="DialogTone.Danger"
            locked
            :actions="failed"
          />
          <span :class="cap">Salvataggio fallito alla chiusura: l’unica uscita</span>
        </div>
        <!-- Ridisegno 17: several texts and the path after them (r04 G02). -->
        <div :class="ex">
          <DialogPanel
            title="Impossibile avviare «Pocket Quest Advance»"
            :tone="DialogTone.Danger"
            :actions="[act('Ho capito', High)]"
            @exit="go"
          >
            <template #texts>
              <p :class="DIALOG_FILE"><strong>Pocket Quest Advance.gba</strong></p>
              <p :class="DIALOG_TEXT">
                Il file del gioco non si legge. Controlla che non sia danneggiato.
              </p>
              <p :class="DIALOG_PATH">D:/Giochi/Game Boy Advance/Pocket Quest Advance.gba</p>
            </template>
          </DialogPanel>
          <span :class="cap"
            >Più testi e il percorso (G02): due righe al massimo, spezzato ovunque. Sopra il gioco
            (overGame) né Esc né lo scrim lo chiudono: B e la × sì</span
          >
        </div>
      </div>
    </section>

    <section :class="block">
      <h3 :class="head">Dal vivo</h3>
      <div :class="ex">
        <Button :tone="ButtonTone.Danger" :icon="Trash2" @click="live = true"
          >Elimina lo slot 3</Button
        >
        <Dialog
          v-model:open="live"
          title="Eliminare lo slot 3?"
          text="Il salvataggio (Ieri, 21:04) si cancella da questo computer e da Google Drive. Non si può annullare."
          :tone="DialogTone.Danger"
          :icon="false"
          :actions="liveActs"
        />
        <span :class="cap"
          >Il focus entra su «Annulla» e non esce; B, Esc, la × o il velo chiudono e il focus torna
          al bottone</span
        >
      </div>
    </section>

    <section :class="block">
      <h3 :class="head">Scrivania · sopra lo schermo</h3>
      <div :class="ex">
        <div :class="stage" :style="size(960, 400)">
          <div :class="scrim">
            <DialogPanel
              title="Riprendere Pocket Quest Advance?"
              text="Ultima partita: Oggi, 18:18."
              :actions="resume"
              @exit="go"
            />
          </div>
        </div>
        <span :class="cap">Velo scrim con blur-dim; il dialog al centro, largo 512</span>
      </div>
    </section>

    <section :class="block">
      <h3 :class="head">Scrivania · largo: scelta di un’immagine</h3>
      <div :class="row">
        <div :ref="el => focusOn(el, '[data-slot=ed-imagepick__opt]:nth-child(2)')" :class="ex">
          <DialogPanel
            title="Copertina di «Mountain Ranger 3D»"
            :size="DialogSize.Fit"
            :actions="coverActs"
            @exit="go"
          >
            <ImagePick v-model="pick" label="Copertina di «Mountain Ranger 3D»">
              <ImagePickOption v-for="i in images" :key="i.value" v-bind="i"
                ><span :class="cover">Mountain Ranger 3D</span></ImagePickOption
              >
              <template #add
                ><ImagePickAdd @click="go">Scegli un’altra immagine…</ImagePickAdd></template
              >
            </ImagePick>
          </DialogPanel>
          <span :class="cap"
            >Cinque scelte; dopo il gruppo, il posto per cambiarla. Spunta sulla scelta, anello
            sulla copertina col focus</span
          >
        </div>
        <div :class="ex">
          <DialogPanel
            title="Copertina di «Pocket Quest Advance»"
            :size="DialogSize.Fit"
            :actions="coverActs"
            @exit="go"
          >
            <ImagePick v-model="pickOne" label="Copertina di «Pocket Quest Advance»">
              <ImagePickOption value="generated" caption="Generata"
                ><span :class="cover">Pocket Quest Advance</span></ImagePickOption
              >
              <template #add><ImagePickAdd @click="go">Scegli un’immagine…</ImagePickAdd></template>
            </ImagePick>
            <FieldNote :tone="NoteTone.Warning"
              >Questa immagine non si può usare: scegli un file JPG o PNG.</FieldNote
            >
            <FieldNote>Gli screenshot che scatti dal menu rapido compaiono qui.</FieldNote>
          </DialogPanel>
          <span :class="cap"
            >Niente icona e nessuno screenshot: la generata e il posto per la propria immagine;
            l’avviso sotto</span
          >
        </div>
      </div>
    </section>
  </template>

  <template v-if="kit.density === KitDensity.Touch">
    <section v-if="upright(kit)" :class="block">
      <h3 :class="head">Telefono · data-density="touch"</h3>
      <div :class="row">
        <div :class="ex">
          <div :class="stage" :style="size(360, 560)">
            <div :class="sheet">
              <DialogPanel
                title="Riprendere Pocket Quest Advance?"
                text="Ultima partita: Oggi, 18:18."
                :actions="resume"
                @exit="go"
              />
            </div>
          </div>
          <span :class="cap"
            >Foglio dal basso, senza maniglia (non si trascina); la Principale per prima, anche nel
            DOM</span
          >
        </div>
        <div :class="ex">
          <div :class="stage" :style="size(360, 560)">
            <div :class="sheet">
              <DialogPanel
                title="I progressi non sono stati salvati"
                text="Il disco è pieno: il file del salvataggio non si può scrivere. Se chiudi ora perdi i progressi."
                :tone="DialogTone.Danger"
                locked
                :actions="failed"
              />
            </div>
          </div>
          <span :class="cap">Senza uscita sicura: niente ×, non si chiude dal velo</span>
        </div>
        <div :ref="el => focusOn(el, '[data-dialog-initial]')" :class="ex">
          <div :class="stage" :style="size(360, 560)">
            <div :class="sheet">
              <DialogPanel
                title="Eliminare lo slot 3?"
                text="Il salvataggio (Ieri, 21:04) si cancella da questo telefono e da Google Drive. Non si può annullare."
                :tone="DialogTone.Danger"
                :icon="false"
                :actions="remove"
                @exit="go"
              />
            </div>
          </div>
          <span :class="cap">L’azione sicura in fondo, sotto il pollice, col focus</span>
        </div>
        <div :ref="el => focusOn(el, '[data-dialog-initial]')" :class="ex">
          <div :class="stage" :style="size(360, 560)">
            <div :class="sheet">
              <DialogPanel
                title="Chiudere senza salvare?"
                text="Le modifiche alla disposizione dei controlli touch non sono salvate."
                :actions="unsaved"
                @exit="go"
              />
            </div>
          </div>
          <span :class="cap">«Salva e chiudi» in fondo, «Chiudi senza salvare» sopra</span>
        </div>
      </div>
    </section>

    <section v-if="upright(kit)" :class="block">
      <h3 :class="head">Telefono · scelta di un’immagine</h3>
      <div :class="ex">
        <div :class="stage" :style="size(360, 640)">
          <div :class="sheet">
            <DialogPanel
              title="Copertina di «Mountain Ranger 3D»"
              :size="DialogSize.Fit"
              :actions="coverActs"
              @exit="go"
            >
              <ImagePick v-model="pick" label="Copertina di «Mountain Ranger 3D»">
                <ImagePickOption v-for="i in images" :key="i.value" v-bind="i"
                  ><span :class="cover">Mountain Ranger 3D</span></ImagePickOption
                >
                <template #add
                  ><ImagePickAdd @click="go">Scegli un’altra immagine…</ImagePickAdd></template
                >
              </ImagePick>
            </DialogPanel>
          </div>
        </div>
        <span :class="cap">Foglio dal basso: tre colonne, le azioni a tutta larghezza</span>
      </div>
    </section>

    <section :class="block">
      <h3 :class="head">DS v2.1 · Foglio in orizzontale · elenco nel Dialog</h3>
      <div :class="row">
        <div :class="ex">
          <div :class="stage" :style="size(852, 393)">
            <div :class="sheetCentre">
              <DialogPanel
                title="Eliminare lo slot 3?"
                text="Il salvataggio si cancella da questo telefono e da Google Drive."
                :size="DialogSize.Landscape"
                :tone="DialogTone.Danger"
                :icon="false"
                :actions="remove"
                @exit="go"
              />
            </div>
          </div>
          <span :class="cap"
            >ed-dialog--landscape: 480 centrato, raggio 28, senza maniglia, azioni in riga</span
          >
        </div>
        <div :class="ex">
          <div :class="stage" :style="size(780, 360)">
            <div :class="sideFit">
              <DialogPanel
                title="Due versioni del salvataggio"
                text="Questo telefono e Google Drive hanno due salvataggi diversi di Pocket Quest Advance. Scegli quale tenere: l’altro resta nei backup."
                :size="DialogSize.Landscape"
                :actions="backup"
                :class="fitStage"
                @exit="go"
              >
                <List>
                  <ListItem title="Questo telefono" sub="Oggi, 10:12" />
                  <ListItem title="Google Drive" sub="Ieri, 21:04 · da PC di casa" />
                </List>
              </DialogPanel>
            </div>
          </div>
          <span :class="cap"
            >UX 57: in orizzontale titolo, testo e corpo scorrono insieme, le azioni restano
            ferme</span
          >
        </div>
        <div v-if="upright(kit)" :class="ex">
          <div :class="stage" :style="size(360, 520)">
            <div :class="sheet">
              <DialogPanel title="Ordine delle cartelle" @exit="go">
                <List>
                  <ListItem title="D:/Giochi" sub="12 giochi" />
                  <ListItem title="E:/ROM" sub="4 giochi" />
                </List>
              </DialogPanel>
            </div>
          </div>
          <span :class="cap">Un elenco dentro il Dialog è surface-container-highest</span>
        </div>
      </div>
    </section>
  </template>

  <template v-if="kit.density === KitDensity.Tv">
    <section :class="block">
      <h3 :class="head">TV · data-layout="tv"</h3>
      <div :class="row">
        <div :ref="el => focusOn(el, '[data-dialog-initial]')" :class="ex">
          <DialogPanel
            title="Eliminare lo slot 3?"
            text="Il salvataggio (Ieri, 21:04) si cancella da questo dispositivo e da Google Drive. Non si può annullare."
            :tone="DialogTone.Danger"
            :icon="false"
            :actions="remove"
            @exit="go"
          />
          <span :class="cap"
            >Pannello 896, padding 32, azioni a sinistra; focus iniziale sull’azione sicura</span
          >
        </div>
        <div :ref="el => focusOn(el, '[data-dialog-initial]')" :class="ex">
          <DialogPanel
            title="Il gioco non è partito"
            text="Il salvataggio rapido non si apre. Puoi riprendere dal salvataggio automatico di ieri, 22:40."
            :actions="autosave"
            stack
            @exit="go"
          />
          <span :class="cap"
            >ed-dialog__foot--stack: due azioni in colonna di pari larghezza, la dominante per
            ultima</span
          >
        </div>
      </div>
    </section>

    <section :class="block">
      <h3 :class="head">TV · con un corpo</h3>
      <div :ref="el => focusOn(el, '[data-ring=within]')" :class="ex">
        <DialogPanel title="Ordina per" @exit="go">
          <RadioGroup v-model="sort" label="Ordina per">
            <RadioGroupItem value="recent">Giocati di recente</RadioGroupItem>
            <RadioGroupItem value="name">Nome</RadioGroupItem>
            <RadioGroupItem value="hours">Ore di gioco</RadioGroupItem>
          </RadioGroup>
        </DialogPanel>
        <span :class="cap">Una scelta che vale subito: nessun bottone, B chiude</span>
      </div>
    </section>

    <section :class="block">
      <h3 :class="head">TV · scelta di un’immagine</h3>
      <div :ref="el => focusOn(el, '[data-slot=ed-imagepick__opt]:nth-child(2)')" :class="ex">
        <DialogPanel
          title="Copertina di «Mountain Ranger 3D»"
          :size="DialogSize.Fit"
          :actions="coverActs"
          @exit="go"
        >
          <ImagePick v-model="pick" label="Copertina di «Mountain Ranger 3D»">
            <ImagePickOption v-for="i in images" :key="i.value" v-bind="i"
              ><span :class="cover">Mountain Ranger 3D</span></ImagePickOption
            >
            <template #add
              ><ImagePickAdd @click="go">Scegli un’altra immagine…</ImagePickAdd></template
            >
          </ImagePick>
        </DialogPanel>
        <span :class="cap"
          >Pannello TV: copertine da 128; la croce sposta il focus, A sceglie, e la copertina col
          focus cresce</span
        >
      </div>
    </section>
  </template>
</template>
