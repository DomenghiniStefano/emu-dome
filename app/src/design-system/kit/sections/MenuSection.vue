<script setup lang="ts">
// Kit «Menu» (project/components/Menu/preview.html), drawn at rest, each sample only at its own
// density: on the desktop the panel under its lit «…» (MenuPanel); on the phone the sheet with the
// game in its head; in TV the 512 panel. The last sample is live (Menu) at every density: open it
// with the «…»; «Elimina i salvataggi…» asks with a Dialog, as the card says.
// The cursor the card draws (`is-active`) shows with `?nav`.
import { ref } from 'vue'
import {
  Ellipsis,
  EyeOff,
  FileDown,
  FolderCog,
  Image,
  Maximize,
  Plus,
  Rewind,
  RotateCcw,
  Star,
  Trash2,
  VolumeX,
} from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonTone } from '@/design-system/components/button'
import { Dialog, DialogPanel, DialogTone } from '@/design-system/components/dialog'
import {
  Menu,
  MenuItem,
  MenuItemTone,
  MenuPanel,
  MenuSeparator,
} from '@/design-system/components/menu'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const anchor = 'flex flex-col items-start gap-1'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const note = 'm-0 text-caption text-ink-muted'
const stage =
  'relative isolate flex-none overflow-hidden rounded-lg border border-outline-variant bg-bg'
const sheet = 'absolute inset-0 flex items-end bg-scrim backdrop-blur-veil'
const centre = 'absolute inset-0 grid place-items-center bg-scrim p-6 backdrop-blur-dim'
const thumb = 'block size-full bg-tonal'
const size = (w: number, h?: number) => ({ width: `${w}px`, height: h ? `${h}px` : undefined })
const go = () => {}
const open = ref(false)
const noted = ref(false)
const confirm = ref(false)
const done = () => (confirm.value = false)
const confirmActs = [
  { label: 'Annulla', emphasis: ButtonEmphasis.Low, run: done },
  {
    label: 'Elimina i salvataggi',
    emphasis: ButtonEmphasis.Medium,
    tone: ButtonTone.Danger,
    loses: true,
    run: done,
  },
]

/** The card draws its second item as the cursor (`is-active`): marked once mounted. */
function cursorOn(root: unknown) {
  if (root instanceof HTMLElement)
    root.querySelectorAll('[role=menuitem]')[1]?.setAttribute('data-nav-focus', '')
}
</script>

<template>
  <p :class="note">
    Ogni esempio solo nella sua densità: scrivania, telefono (touch) o TV, da scegliere in alto.
  </p>

  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :ref="cursorOn" :class="ex">
        <div :class="anchor">
          <Button
            :emphasis="ButtonEmphasis.Low"
            :icon="Ellipsis"
            label="Altre azioni"
            aria-haspopup="menu"
            aria-expanded="true"
            @click="go"
          />
          <MenuPanel label="Azioni sul gioco">
            <MenuItem :icon="Image" @select="go">Scegli la copertina…</MenuItem>
            <MenuItem :icon="Star" @select="go">Aggiungi ai preferiti</MenuItem>
            <MenuItem :icon="EyeOff" @select="go">Nascondi dalla libreria</MenuItem>
            <MenuSeparator />
            <MenuItem :icon="Trash2" :tone="MenuItemTone.Danger" @select="go"
              >Elimina i salvataggi…</MenuItem
            >
          </MenuPanel>
        </div>
        <span :class="cap"
          >Aperto dal «…» (resta acceso): il cursore è l’anello interno; l’azione che distrugge in
          fondo, dopo il separatore</span
        >
      </div>
      <div :class="ex">
        <div :class="anchor">
          <Button
            :emphasis="ButtonEmphasis.Low"
            :icon="Ellipsis"
            label="Altre azioni"
            aria-haspopup="menu"
            aria-expanded="true"
            @click="go"
          />
          <MenuPanel label="Azioni sul gioco">
            <MenuItem :icon="Star" @select="go">Togli dai preferiti</MenuItem>
            <MenuItem :icon="EyeOff" @select="go"
              >Mostra di nuovo nella libreria di questo dispositivo</MenuItem
            >
            <MenuItem :icon="FileDown" disabled hint="Ancora nessun salvataggio" @select="go"
              >Esporta i salvataggi</MenuItem
            >
          </MenuPanel>
        </div>
        <span :class="cap"
          >Una voce lunga va a capo; una voce spenta resta visibile e dice perché</span
        >
      </div>
      <!-- Ridisegno 29: «Altro» of the game toolbar, an item that stays on (`checked`) and the key. -->
      <div :class="ex">
        <div :class="anchor">
          <Button
            :emphasis="ButtonEmphasis.Low"
            :icon="Ellipsis"
            label="Altro"
            aria-haspopup="menu"
            aria-expanded="true"
            @click="go"
          />
          <MenuPanel label="Altro">
            <MenuItem :icon="VolumeX" checked @select="go">Muto</MenuItem>
            <MenuItem :icon="Maximize" :checked="false" shortcut="F11" @select="go"
              >A schermo intero</MenuItem
            >
            <MenuItem :icon="Rewind" shortcut="Backspace" @select="go">Riavvolgi</MenuItem>
          </MenuPanel>
        </div>
        <span :class="cap"
          >`checked` e `shortcut` (Ridisegno 29, «Altro» della barra del gioco): la voce che resta
          accesa ha il segno di scelta in fondo; il tasto come Kbd in fondo alla riga</span
        >
      </div>
    </div>
  </section>

  <section v-if="kit.density === KitDensity.Touch" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="ex">
      <div :class="stage" :style="size(360, 600)">
        <div :class="sheet">
          <DialogPanel title="Pocket Quest Advance" meta="Game Boy Advance" @exit="go">
            <template #thumb><span :class="thumb" /></template>
            <MenuPanel label="Azioni sul gioco">
              <MenuItem :icon="Image" @select="go">Scegli la copertina…</MenuItem>
              <MenuItem :icon="Star" @select="go">Aggiungi ai preferiti</MenuItem>
              <MenuItem :icon="EyeOff" @select="go">Nascondi dalla libreria</MenuItem>
              <MenuSeparator />
              <MenuItem :icon="Trash2" :tone="MenuItemTone.Danger" @select="go"
                >Elimina i salvataggi…</MenuItem
              >
            </MenuPanel>
          </DialogPanel>
        </div>
      </div>
      <span :class="cap"
        >Sul telefono il menu va in un foglio dal basso (Dialog), con il gioco in testa; voci alte
        48</span
      >
    </div>
  </section>

  <section v-if="kit.density === KitDensity.Tv" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :ref="cursorOn" :class="ex">
      <div :class="stage" :style="size(1392, 720)">
        <div :class="centre">
          <DialogPanel title="Pocket Quest Advance" meta="Game Boy Advance" @exit="go">
            <MenuPanel label="Azioni sul gioco">
              <MenuItem :icon="Image" @select="go">Scegli la copertina…</MenuItem>
              <MenuItem :icon="Star" @select="go">Aggiungi ai preferiti</MenuItem>
              <MenuItem :icon="EyeOff" @select="go">Nascondi dalla libreria</MenuItem>
              <MenuSeparator />
              <MenuItem :icon="Trash2" :tone="MenuItemTone.Danger" @select="go"
                >Elimina i salvataggi…</MenuItem
              >
            </MenuPanel>
          </DialogPanel>
        </div>
      </div>
      <span :class="cap"
        >In TV si apre col tasto delle opzioni del controller, in un Dialog TV largo 512; voci alte
        64, B chiude</span
      >
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Dal vivo</h3>
    <div :class="ex">
      <Menu v-model:open="open" label="Azioni sul gioco" title="Pocket Quest Advance">
        <template #trigger>
          <Button :emphasis="ButtonEmphasis.Low" :icon="Ellipsis" label="Altre azioni" />
        </template>
        <MenuItem :icon="Image" @select="go">Scegli la copertina…</MenuItem>
        <MenuItem :icon="Star" @select="go">Aggiungi ai preferiti</MenuItem>
        <MenuSeparator />
        <MenuItem :icon="Trash2" :tone="MenuItemTone.Danger" @select="confirm = true"
          >Elimina i salvataggi…</MenuItem
        >
      </Menu>
      <Dialog
        v-model:open="confirm"
        title="Eliminare i salvataggi di Pocket Quest Advance?"
        :tone="DialogTone.Danger"
        :icon="false"
        :actions="confirmActs"
      />
      <span :class="cap"
        >Invio o A sul «…» apre (sul telefono e in TV un Dialog), B chiude e torna al «…»; «Elimina
        i salvataggi…» chiede conferma</span
      >
    </div>
    <div :class="ex">
      <Menu
        v-model:open="noted"
        label="Altri strumenti"
        title="Altro"
        meta="Nintendo DS, in verticale"
        note="Gli schermi si possono solo spostare e ridimensionare."
        side="right"
        align="start"
      >
        <template #trigger>
          <Button :emphasis="ButtonEmphasis.Low" :icon="Ellipsis" label="Altro" />
        </template>
        <MenuItem :icon="Plus" disabled hint="Non hai tolto nessun pulsante." @select="go"
          >Aggiungi</MenuItem
        >
        <MenuSeparator />
        <MenuItem :icon="RotateCcw" :tone="MenuItemTone.Danger" @select="go"
          >Ripristina la disposizione predefinita</MenuItem
        >
      </Menu>
      <span :class="cap"
        >`note` (Ridisegno 20, «Altro» dell’editor dei controlli touch): perché mancano delle voci,
        sotto di esse; nel Dialog la nota del Dialog. `side` / `align` (la barra del gioco su un
        bordo laterale): sul desktop si apre accanto al «…», qui a destra</span
      >
    </div>
  </section>

  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Ridisegno 2 · una voce che porta in un’altra sezione</h3>
    <div :class="ex">
      <MenuPanel label="Libreria">
        <MenuItem :icon="Plus" @select="go">Aggiungi giochi</MenuItem>
        <MenuItem :icon="FolderCog" jump="Impostazioni" @select="go">Gestisci cartelle</MenuItem>
      </MenuPanel>
      <span :class="cap"
        >ed-menu__jump: il nome della sezione in ink-muted e arrow-up-right 16 in coda (descrive la
        voce); il menu è largo almeno 280. Confronta a02-024</span
      >
    </div>
  </section>
</template>
