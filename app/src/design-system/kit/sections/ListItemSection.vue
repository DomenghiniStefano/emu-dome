<script setup lang="ts">
// Kit «ListItem» (project/components/ListItem/preview.html), block by block. Hover cannot be drawn
// at rest; the focus is drawn with `data-nav-focus` and `?nav` on the page's URL. The game rows
// with a cover (the preview's second list) wait for the library's card.
import { Cloud, Gamepad2, Info, Joystick, Keyboard, Monitor, RefreshCw } from '@lucide/vue'
import { Ellipsis, Smartphone, Trash2, UserRound } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { List, ListItem, ListItemTone, ListItemTrail } from '@/design-system/components/list'
import { Text } from '@/design-system/components/text'
// Ridisegno 26: rows that are checkboxes, a title alone in the trail.
import { reactive } from 'vue'
import { ListItemTitle } from '@/design-system/components/list'
import { Badge, BadgeTone } from '@/design-system/components/badge'
// Ridisegno 2 · 03
import { Megaphone } from '@lucide/vue'
import { ButtonSize } from '@/design-system/components/button'
import { CheatItem, NoticeItem } from '@/design-system/components/list'
const picks = reactive({ auto: true, slot3: false })
const cheats = reactive({ coins: true, health: false })

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const { Page, Jump } = ListItemTrail
const go = () => {}
</script>

<template>
  <section :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <List class="w-sm">
          <ListItem
            :icon="Keyboard"
            title="Rimappa i tasti"
            sub="Cambia cosa fa ogni tasto"
            :trail="Page"
            @click="go"
          />
          <ListItem
            :icon="Monitor"
            title="Effetto schermo"
            sub="Video"
            value="CRT"
            :trail="Page"
            @click="go"
          />
          <ListItem
            :icon="Joystick"
            title="Levette e grilletti"
            sub="Zona morta 15%"
            :trail="Page"
            data-nav-focus
            @click="go"
          />
          <ListItem
            :icon="Smartphone"
            title="Controlli touch"
            sub="Solo sul telefono"
            :trail="Page"
            disabled
          />
        </List>
        <span :class="cap"
          >Righe che aprono una pagina: valore a destra, focus, non disponibile</span
        >
      </div>
      <div :class="ex">
        <List class="w-xs">
          <ListItem
            :icon="Trash2"
            :tone="ListItemTone.Danger"
            title="Elimina tutti i salvataggi"
            @click="go"
          />
        </List>
        <span :class="cap">Azione distruttiva</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="ex" data-density="touch">
      <List class="w-xs">
        <ListItem
          :icon="Keyboard"
          title="Rimappa i tasti"
          sub="Cambia cosa fa ogni tasto"
          :trail="Page"
          @click="go"
        />
        <ListItem
          :icon="Monitor"
          title="Effetto schermo"
          sub="Video"
          value="CRT"
          :trail="Page"
          @click="go"
        />
      </List>
      <span :class="cap">Alta 56, separatori dopo l’icona</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="ex" data-layout="tv">
      <List class="w-4xl">
        <ListItem
          :icon="Gamepad2"
          title="Rimappa i tasti"
          sub="Cambia cosa fa ogni tasto"
          :trail="Page"
          data-nav-focus
          @click="go"
        />
        <ListItem
          :icon="Monitor"
          title="Effetto schermo"
          sub="Video"
          value="CRT"
          :trail="Page"
          @click="go"
        />
        <ListItem as="div" :icon="Gamepad2" title="Pocket Quest Advance" sub="14 h · oggi">
          <template #trail>
            <Button
              :emphasis="ButtonEmphasis.Low"
              :icon="Ellipsis"
              label="Altre azioni"
              data-nav-focus
              @click="go"
            />
          </template>
        </ListItem>
      </List>
      <span :class="cap"
        >Alta 96, focus dentro la riga; una riga ferma si accende quando il suo comando ha il
        focus</span
      >
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Porta in un’altra sezione</h3>
    <div :class="row">
      <div v-for="d in ['desk', 'touch']" :key="d" :class="ex">
        <List
          :class="d === 'touch' ? 'w-xs' : 'w-sm'"
          :data-density="d === 'touch' ? 'touch' : undefined"
        >
          <ListItem
            :icon="UserRound"
            title="Account Google"
            sub="giulia@esempio.it"
            :trail="Page"
            @click="go"
          />
          <ListItem
            :icon="RefreshCw"
            title="Cosa sincronizzare"
            sub="Salvataggi, impostazioni"
            :trail="Jump"
            section="Cloud"
            @click="go"
          />
          <ListItem
            :icon="Cloud"
            title="Giochi su Google Drive"
            :trail="Jump"
            section="Cloud"
            @click="go"
          />
        </List>
        <span :class="cap">{{
          d === 'touch'
            ? 'Telefono: la stessa riga, alta 56'
            : 'In coda il nome della sezione e la freccia che esce: si sa prima di toccare che si cambia sezione'
        }}</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Testo corrente nelle righe · data-density="touch"</h3>
    <div :class="ex" data-density="touch">
      <List class="w-sm">
        <ListItem as="div" :icon="Info">
          <Text
            >EmuDome tiene tutto in una cartella «EmuDome» del tuo Google Drive. Non usa server suoi
            e non vede gli altri tuoi file.</Text
          >
        </ListItem>
        <ListItem as="div" :icon="RefreshCw">
          <Text
            >Quando apri un gioco, EmuDome scarica i suoi salvataggi più recenti; quando lo chiudi,
            copia i tuoi su Google Drive.</Text
          >
        </ListItem>
      </List>
      <span :class="cap">Text nella riga con l’icona</span>
    </div>
  </section>

  <!-- Ridisegno 26: rows that are checkboxes (Spazio › Salvataggi rapidi), a title in the trail. -->
  <section :class="block">
    <h3 :class="head">Righe con la Checkbox in coda</h3>
    <div :class="row">
      <div :class="ex">
        <List class="w-sm" role="group" aria-label="Pocket Quest Advance">
          <ListItem
            :checked="
              picks.auto && picks.slot3 ? true : picks.auto || picks.slot3 ? 'mixed' : false
            "
            title="Pocket Quest Advance"
            @click="picks.auto = picks.slot3 = !(picks.auto && picks.slot3)"
          />
          <ListItem
            :checked="picks.auto"
            title="Automatico"
            sub="Ieri · 1,2 MB"
            @click="picks.auto = !picks.auto"
          />
          <ListItem
            :checked="picks.slot3"
            title="Slot 3"
            sub="3 giorni fa · 1,1 MB"
            @click="picks.slot3 = !picks.slot3"
          />
        </List>
        <span :class="cap">checked: true · false · 'mixed' (il gioco, scelto in parte)</span>
      </div>
      <div :class="ex">
        <List class="w-sm">
          <ListItem as="div" title="Pocket Quest Advance" sub="GBA · In Giochi">
            <template #trail>
              <ListItemTitle>1,2 GB</ListItemTitle>
            </template>
          </ListItem>
        </List>
        <span :class="cap">ListItemTitle in coda: la misura del gioco</span>
      </div>
      <!-- Ridisegno 23: the `below` slot, under the sub (r10-y02 p). -->
      <div :class="ex">
        <List class="w-sm">
          <ListItem as="div" title="Pocket Quest Advance" sub="Game Boy Advance · 4 MB">
            <template #below>
              <span class="mt-1 flex"><Badge :tone="BadgeTone.Success">Su entrambi</Badge></span>
            </template>
          </ListItem>
        </List>
        <span :class="cap">below: il Badge sotto la riga (Cloud, telefono)</span>
      </div>
    </div>
  </section>
  <!-- Ridisegno 2 · 03: the package's ListItem rows (DS.md «ListItem»), frames a03-003 (go),
       a03-101 (cheat), a13-006 (notice). -->
  <section :class="block">
    <h3 :class="head">Ridisegno 2 · 03: go · cheat · notice · is-found</h3>
    <div :class="row">
      <div :class="ex">
        <List class="w-sm">
          <ListItem
            as="a"
            href="#kit"
            title="Rimappa i pulsanti"
            sub="Come gli altri giochi GBA"
            :trail="Page"
          />
          <ListItem
            title="Controlli touch"
            sub="Uguali per tutti i giochi GBA"
            :trail="Page"
            found
            @click="go"
          />
        </List>
        <span :class="cap">ed-item--go (trail Page) · is-found (found, 2 s)</span>
      </div>
      <div :class="ex">
        <List class="w-sm">
          <CheatItem v-model="cheats.coins" title="Monete infinite" sub="GameShark · 2 righe" />
          <CheatItem
            v-model="cheats.health"
            title="Salute al massimo"
            sub="Action Replay · 1 riga"
          />
        </List>
        <span :class="cap">CheatItem (ed-item--cheat, ed-item__switch)</span>
      </div>
      <div :class="ex">
        <List class="w-sm">
          <CheatItem
            v-model="cheats.coins"
            title="Monete infinite"
            sub="GameShark · 2 righe"
            no-more
          />
        </List>
        <span :class="cap">CheatItem no-more (in gioco, senza «…»)</span>
      </div>
      <div :class="ex">
        <div class="ed-scrollarea h-24 w-sm">
          <List>
            <ListItem title="Lingua" :trail="Page" @click="go" />
            <ListItem title="Tema" :trail="Page" @click="go" />
            <ListItem title="Colore" :trail="Page" @click="go" />
          </List>
        </div>
        <span :class="cap">ed-scrollarea (spazio per l’anello in alto e in basso)</span>
      </div>
      <div :class="ex">
        <List class="w-sm">
          <NoticeItem
            :icon="RefreshCw"
            title="Sincronizzazione completata"
            text="1 file caricato su Google Drive."
            time="11:20"
            unread
          />
          <NoticeItem
            :icon="Megaphone"
            title="Novità della versione 0.0.42"
            text="Il menu rapido ha le opzioni di velocità una sopra l’altra."
            time="Ieri"
          >
            <Button :size="ButtonSize.Small">Leggi</Button>
          </NoticeItem>
        </List>
        <span :class="cap">NoticeItem (ed-item--notice, is-unread, ed-notice__actions)</span>
      </div>
    </div>
  </section>
</template>
