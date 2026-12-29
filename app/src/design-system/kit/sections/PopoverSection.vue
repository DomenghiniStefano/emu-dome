<script setup lang="ts">
// Kit «Popover» (project/components/Popover/preview.html), drawn at rest, each sample only at its
// own density: on the desktop the panel under its lit button (sort and filter, the notifications),
// and a live one; on the phone the same content in a sheet (Dialog) with its action Medium, and
// `full` inside the margins 16 (DS v2.1).
import { ref } from 'vue'
import {
  ArrowDownUp,
  Bell,
  CheckCheck,
  ChevronDown,
  CircleCheck,
  Ellipsis,
  FolderPlus,
  Gauge,
  RefreshCw,
  Undo2,
} from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Checkbox } from '@/design-system/components/checkbox'
import { DialogPanel } from '@/design-system/components/dialog'
import { List, ListItem } from '@/design-system/components/list'
import { GroupLabel, Popover, PopoverPanel } from '@/design-system/components/popover'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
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
const inset = 'absolute inset-x-4 top-4'
const size = (w: number, h?: number) => ({ width: `${w}px`, height: h ? `${h}px` : undefined })
const go = () => {}
const sort = ref('recent')
const hidden = ref(false)
const open = ref(false)
const reset = { label: 'Ripristina', icon: Undo2, run: go }
const resetActs = [{ ...reset, emphasis: ButtonEmphasis.Medium }]
// Ridisegno 27
const open2 = ref(false)
const markAll = {
  label: 'Segna tutte come lette',
  icon: CheckCheck,
  disabled: true,
  note: 'Sono già tutte lette.',
  run: go,
}
// Ridisegno 29
const slot = ref('1')
const open3 = ref(false)
const speed = ref('normal')
const opener = ref<HTMLElement | null>(null)
function openFrom(e: MouseEvent) {
  opener.value = e.currentTarget as HTMLElement
  open3.value = !open3.value
}
</script>

<template>
  <p :class="note">
    Ogni esempio solo nella sua densità: scrivania, telefono (touch) o TV, da scegliere in alto.
  </p>

  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="anchor">
          <Button
            :size="ButtonSize.Small"
            :icon="ArrowDownUp"
            aria-haspopup="dialog"
            aria-expanded="true"
            @click="go"
            >Ordina: giocati di recente</Button
          >
          <PopoverPanel title="Ordina e filtra">
            <GroupLabel>Ordina per</GroupLabel>
            <RadioGroup v-model="sort" label="Ordina per">
              <RadioGroupItem value="recent">Giocati di recente</RadioGroupItem>
              <RadioGroupItem value="name">Nome</RadioGroupItem>
              <RadioGroupItem value="hours">Ore di gioco</RadioGroupItem>
            </RadioGroup>
            <GroupLabel>Mostra</GroupLabel>
            <Checkbox v-model="hidden">Anche i giochi nascosti</Checkbox>
            <template #foot>
              <Button
                :emphasis="ButtonEmphasis.Low"
                :size="ButtonSize.Small"
                :icon="Undo2"
                class="-ml-(--d-pad-x-sm)"
                @click="go"
                >Ripristina</Button
              >
            </template>
          </PopoverPanel>
        </div>
        <span :class="cap"
          >Sotto il suo bottone (che resta acceso): le scelte valgono subito; «Ripristina» nel
          piede, sempre in vista</span
        >
      </div>
      <div :class="ex">
        <div :class="anchor">
          <Button
            :emphasis="ButtonEmphasis.Low"
            :icon="Bell"
            label="Notifiche"
            aria-haspopup="dialog"
            aria-expanded="true"
            @click="go"
          />
          <PopoverPanel title="Notifiche">
            <List>
              <ListItem
                :icon="CircleCheck"
                title="Copia su Google Drive completata"
                sub="5 min fa · 14 salvataggi"
              />
              <ListItem :icon="FolderPlus" title="Trovati 12 giochi in D:/Giochi" sub="1 h fa" />
              <ListItem :icon="RefreshCw" title="Il core del 3DS è stato aggiornato" sub="ieri" />
            </List>
          </PopoverPanel>
        </div>
        <span :class="cap">Le notifiche: il corpo scorre, la testa resta</span>
      </div>
      <div :class="ex">
        <PopoverPanel title="Disposizione degli schermi" stretch class="max-h-popover-body">
          <template #action>
            <Button
              :emphasis="ButtonEmphasis.Low"
              :size="ButtonSize.Small"
              :icon="ChevronDown"
              @click="go"
              >Riduci</Button
            >
          </template>
          <GroupLabel>Parti da</GroupLabel>
          <p class="m-0 text-(length:--d-caption-fs) text-ink-muted">
            Trascina uno schermo per spostarlo, l’angolo per ridimensionarlo.
          </p>
          <template #foot>
            <Button :emphasis="ButtonEmphasis.High" :size="ButtonSize.Small" @click="go"
              >Salva</Button
            >
          </template>
        </PopoverPanel>
        <span :class="cap"
          >`action`: un pulsante in testa; `stretch`: il corpo prende l’altezza che il pannello
          ha</span
        >
      </div>
      <div :class="ex">
        <Popover v-model:open="open" title="Ordina e filtra" :action="reset">
          <template #trigger>
            <Button :size="ButtonSize.Small" :icon="ArrowDownUp">Ordina</Button>
          </template>
          <GroupLabel>Ordina per</GroupLabel>
          <RadioGroup v-model="sort" label="Ordina per">
            <RadioGroupItem value="recent">Giocati di recente</RadioGroupItem>
            <RadioGroupItem value="name">Nome</RadioGroupItem>
          </RadioGroup>
        </Popover>
        <span :class="cap"
          >Dal vivo: si apre sul valore scelto; Esc, B o Tab oltre la fine chiudono</span
        >
      </div>
      <!-- Ridisegno 27: the foot's action unavailable (`disabled`: nothing left to read). -->
      <div :class="ex">
        <Popover v-model:open="open2" title="Notifiche" :action="markAll">
          <template #trigger>
            <Button :emphasis="ButtonEmphasis.Low" :icon="Bell" label="Notifiche" />
          </template>
          <List>
            <ListItem :icon="RefreshCw" title="Sincronizzazione completata" sub="ieri" />
          </List>
        </Popover>
        <span :class="cap">L’azione del piede non disponibile: niente da segnare come letto</span>
      </div>
      <!-- Ridisegno 29: the game toolbar's panels: `wide` (512) and hung from an `opener`. -->
      <div :class="ex">
        <PopoverPanel title="Salvataggi" wide>
          <Segmented v-model="slot" label="Slot">
            <SegmentedItem v-for="n in 5" :key="n" :value="String(n)">Slot {{ n }}</SegmentedItem>
          </Segmented>
          <template #foot>
            <Button
              :emphasis="ButtonEmphasis.Low"
              :size="ButtonSize.Small"
              class="-ml-(--d-pad-x-sm)"
              @click="go"
              >Altri slot e salvataggi</Button
            >
          </template>
        </PopoverPanel>
        <span :class="cap"
          >`wide` (Ridisegno 29, «Salvataggi» della barra del gioco): largo 512 per la fila dei
          cinque slot</span
        >
      </div>
      <div :class="ex">
        <Button
          :size="ButtonSize.Small"
          :icon="Gauge"
          tabindex="-1"
          @mousedown.prevent
          @click="(e: MouseEvent) => openFrom(e)"
          >Velocità</Button
        >
        <Popover v-model:open="open3" :opener="opener" title="Velocità" side="right" align="start">
          <RadioGroup v-model="speed" label="Velocità">
            <RadioGroupItem value="normal">Normale</RadioGroupItem>
            <RadioGroupItem value="fast">Veloce</RadioGroupItem>
          </RadioGroup>
        </Popover>
        <span :class="cap"
          >`opener` (Ridisegno 29): appeso a un bottone che non prende il focus (la barra del
          gioco); chiuso, il focus non torna al bottone. `side` / `align` (la barra su un bordo
          laterale): si apre accanto al bottone, qui a destra</span
        >
      </div>
    </div>
  </section>

  <section v-if="kit.density === KitDensity.Touch" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="stage" :style="size(360, 560)">
          <div :class="sheet">
            <DialogPanel title="Ordina e filtra" :actions="resetActs" @exit="go">
              <GroupLabel>Ordina per</GroupLabel>
              <RadioGroup v-model="sort" label="Ordina per">
                <RadioGroupItem value="recent">Giocati di recente</RadioGroupItem>
                <RadioGroupItem value="name">Nome</RadioGroupItem>
                <RadioGroupItem value="hours">Ore di gioco</RadioGroupItem>
              </RadioGroup>
              <GroupLabel>Mostra</GroupLabel>
              <Checkbox v-model="hidden">Anche i giochi nascosti</Checkbox>
            </DialogPanel>
          </div>
        </div>
        <span :class="cap"
          >Sul telefono lo stesso contenuto va in un foglio dal basso (Dialog); «Ripristina» diventa
          Secondario</span
        >
      </div>
      <div :class="ex">
        <div :class="stage" :style="size(393, 180)">
          <div :class="inset">
            <PopoverPanel full>
              <p class="m-0 pt-3 text-body-touch text-ink">Disposizione degli schermi</p>
            </PopoverPanel>
          </div>
        </div>
        <span :class="cap">ed-popover--full dentro i margini 16</span>
      </div>
    </div>
  </section>

  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Ridisegno 2 · le notifiche</h3>
    <div :class="ex">
      <div :class="stage" :style="size(440, 520)">
        <div :class="inset">
          <PopoverPanel title="Notifiche" notices>
            <template #action>
              <Button
                :emphasis="ButtonEmphasis.Low"
                :size="ButtonSize.Small"
                :icon="CheckCheck"
                label="Segna tutte come lette"
                @click="go"
              />
              <Button
                :emphasis="ButtonEmphasis.Low"
                :size="ButtonSize.Small"
                :icon="Ellipsis"
                label="Altre azioni sulle notifiche"
                aria-haspopup="menu"
                @click="go"
              />
            </template>
            <GroupLabel>Oggi</GroupLabel>
            <List>
              <ListItem
                v-for="n in 8"
                :key="n"
                :icon="Bell"
                :title="`Notifica ${n}`"
                sub="Il testo della notifica, su due righe al massimo"
              />
            </List>
          </PopoverPanel>
        </div>
      </div>
      <span :class="cap"
        >ed-popover--notices: 400, alto fino a 600; ed-popover__acts check-check e «…» nella testa;
        niente piede; il corpo sfuma negli ultimi 24. Le righe ed-item--notice e il Segmented
        arrivano con R2-03 / R2-05. Confronta a13-008</span
      >
    </div>
  </section>
</template>
