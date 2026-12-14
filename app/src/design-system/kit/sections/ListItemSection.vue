<script setup lang="ts">
// Kit «ListItem» (project/components/ListItem/preview.html), block by block. Hover cannot be drawn
// at rest; the focus is drawn with `data-nav-focus` and `?nav` on the page's URL. The game rows
// with a cover (the preview's second list) wait for the library's card.
import { Cloud, Gamepad2, Info, Joystick, Keyboard, Monitor, RefreshCw } from '@lucide/vue'
import { Ellipsis, Smartphone, Trash2, UserRound } from '@lucide/vue'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { List, ListItem, ListItemTone, ListItemTrail } from '@/design-system/components/list'
import { Text } from '@/design-system/components/text'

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
</template>
