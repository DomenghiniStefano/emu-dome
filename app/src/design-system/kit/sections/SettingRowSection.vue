<script setup lang="ts">
// Kit «SettingRow» (project/components/SettingRow/preview.html): the control beside the name and
// under it, the ordered choice, the theme and the accent, the states (default, changed, inherited,
// changed at a console or a game, locked), a game's summary, the phone and TV; plus the highlighted
// row (the arrival from a search) and the empty folders, which the card's text asks for. Fake data;
// each sample only at its own density, the one chosen at the top of the page. In TV ◀ ▶ change the
// value of the focused row, X resets it.
import { reactive, ref } from 'vue'
import { Folder, FolderPlus, Image, X } from '@lucide/vue'
import { RadioGroupItem } from 'reka-ui'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { ChoiceCard, ChoiceGroup } from '@/design-system/components/card'
import { DateTimeField } from '@/design-system/components/date-time-field'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { Input } from '@/design-system/components/input'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { Select } from '@/design-system/components/select'
import {
  SettingLayout,
  SettingOrder,
  SettingRow,
  Swatches,
} from '@/design-system/components/setting-row'
import { Slider } from '@/design-system/components/slider'
import { Switch } from '@/design-system/components/switch'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-xl font-mono text-caption text-ink-faint'
const quiet = 'text-(length:--d-body-fs) leading-(--d-body-lh) text-ink-muted'
const under = 'flex w-full flex-col gap-2'
const cards = 'grid w-full grid-cols-3 items-stretch gap-3'
const phone = 'w-90 overflow-hidden rounded-lg border border-outline-variant bg-surface'
const flat = 'rounded-none bg-transparent'
const w = (px: number) => ({ width: `${px}px` })
const { Keep, Under } = SettingLayout
// Ridisegno 2 · 03: «Arriva da una ricerca» rings the FPS row again for 2 s.
const found = ref(false)
function refind() {
  found.value = false
  setTimeout(() => (found.value = true))
}

const v = reactive({
  group: true,
  autosave: '5',
  lang: 'system',
  volume: 80,
  name: 'Simo',
  clock: '2004-01-01T00:00',
  turbo: false,
  surround: 'cover',
  theme: 'dark',
  size: 'int',
  vibrate: true,
  fps: false,
  accent: 'iris',
  accentTv: 'cobalt',
  accentPhone: 'dome',
  cpu: 50,
})
const sizeModified = ref(true)
const surroundModified = ref(true)
const accentModified = ref(true)
const languages = [
  { value: 'system', label: 'Come il sistema (Italiano)' },
  { value: 'en', label: 'English' },
]
const years = { minYear: 1980, maxYear: 2099, locale: 'it-IT' }
const sizes = [
  { value: 'fit', label: 'Adatta' },
  { value: 'int', label: 'Pixel interi' },
  { value: 'fill', label: 'Riempi' },
]
const themes = [
  { value: 'system', label: 'Come il sistema' },
  { value: 'dark', label: 'Scuro' },
  { value: 'black', label: 'Nero' },
  { value: 'light', label: 'Chiaro' },
]
const accents = [
  { value: 'dome', label: 'Ambra' },
  { value: 'iris', label: 'Viola' },
  { value: 'cobalt', label: 'Blu' },
  { value: 'lagoon', label: 'Verde acqua' },
  { value: 'berry', label: 'Rosa' },
]
const surrounds = [
  { value: 'black', title: 'Nero', text: 'Niente distrazioni', media: 'bg-letterbox' },
  {
    value: 'cover',
    title: 'Colore della copertina',
    text: 'Una sfumatura presa dalla copertina',
    media: 'bg-cover-generated',
  },
  {
    value: 'ready',
    title: 'Sfondo pronto',
    text: 'Sfumature e motivi di EmuDome',
    media: 'haze opacity-100',
  },
]
const folders = ref([
  { path: 'D:/Giochi', count: '412 giochi' },
  { path: 'C:/Users/Simo/ROM', count: '37 giochi' },
])
const layouts = [
  { value: 'v', label: 'Verticale' },
  { value: 's', label: 'Affiancati' },
  { value: 'b', label: 'Grande e piccolo' },
  { value: 't', label: 'Solo lo schermo superiore' },
  { value: 'o', label: 'Solo lo schermo inferiore' },
]
const cycle = ref(['v', 's', 'b', 't'])
const nameOf = (list: { value: string; label: string }[], value: string) =>
  list.find(o => o.value === value)?.label ?? value
const noop = () => {}
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania · controllo accanto</h3>
    <div :class="row">
      <div :class="ex">
        <List :style="w(880)">
          <SettingRow
            v-slot="p"
            as="label"
            :layout="Keep"
            title="Raggruppa le versioni dello stesso gioco"
            desc="Un riquadro per gioco, con le sue versioni nei dettagli."
          >
            <Switch
              :id="p.controlId"
              v-model="v.group"
              :labelledby="p.labelledby"
              :describedby="p.describedby"
            />
          </SettingRow>
          <SettingRow
            v-slot="p"
            title="Salvataggio rapido automatico"
            desc="Uno slot che EmuDome aggiorna da solo mentre giochi."
          >
            <Segmented
              v-model="v.autosave"
              label="Salvataggio rapido automatico"
              :aria-describedby="p.describedby"
            >
              <SegmentedItem value="1">Ogni minuto</SegmentedItem>
              <SegmentedItem value="5">Ogni 5 minuti</SegmentedItem>
              <SegmentedItem value="0">Mai</SegmentedItem>
            </Segmented>
          </SettingRow>
          <SettingRow
            v-slot="p"
            title="Lingua"
            desc="La lingua di EmuDome. I giochi restano nella loro lingua."
          >
            <Select
              v-model="v.lang"
              :options="languages"
              :labelledby="p.labelledby"
              :aria-describedby="p.describedby"
            />
          </SettingRow>
          <SettingRow
            v-slot="p"
            title="Volume"
            desc="Volume dei giochi, indipendente dal volume del sistema."
          >
            <Slider v-model="v.volume" :value-text="`${v.volume} %`" :labelledby="p.labelledby" />
          </SettingRow>
          <SettingRow v-slot="p" title="Nome utente" desc="Il nome che i giochi vedono.">
            <Input
              v-model="v.name"
              :aria-labelledby="p.labelledby"
              :aria-describedby="p.describedby"
            />
          </SettingRow>
          <SettingRow
            v-slot="p"
            title="Data e ora"
            desc="Il gioco parte da questo momento ogni volta che lo apri."
          >
            <DateTimeField
              v-model="v.clock"
              v-bind="years"
              :labelledby="p.labelledby"
              :describedby="p.describedby"
            />
          </SettingRow>
          <SettingRow
            :layout="Keep"
            title="Immagine di sfondo"
            desc="JPG o PNG; si adatta allo schermo."
          >
            <span :class="quiet">Nessuna immagine</span>
            <Button :size="ButtonSize.Small" :icon="Image" @click="noop"
              >Scegli un’immagine…</Button
            >
          </SettingRow>
          <!-- Ridisegno 24: a button beside the name, under it on the phone (`Action`). -->
          <SettingRow
            :layout="SettingLayout.Action"
            title="Disposizione dei controlli touch"
            desc="Posizione e dimensione dei pulsanti"
          >
            <Button :size="ButtonSize.Small" :icon="Image" @click="noop">Apri l’editor</Button>
          </SettingRow>
          <ListItem
            title="Rimappatura dei pulsanti"
            sub="Quale pulsante fa cosa, per tutti i giochi, per console o per un gioco"
            value="Predefinita"
            :trail="ListItemTrail.Page"
            @click="noop"
          />
          <SettingRow
            v-slot="p"
            as="label"
            :layout="Keep"
            soon
            title="Pressione ripetuta (turbo)"
            desc="Pulsanti che si ripetono da soli finché li tieni premuti."
          >
            <Switch
              :id="p.controlId"
              v-model="v.turbo"
              :labelledby="p.labelledby"
              :describedby="p.describedby"
              :disabled="p.disabled"
            />
          </SettingRow>
        </List>
        <span :class="cap"
          >Switch (la riga intera è l’etichetta), Segmented, Select, Slider, Input, DateTimeField,
          Button; la riga che apre una pagina è un ListItem; «Prossimamente»: tutto spento tranne il
          Badge</span
        >
      </div>
    </div>

    <h3 :class="head">Scrivania · controllo sotto</h3>
    <div :class="row">
      <div :class="ex">
        <List :style="w(880)">
          <SettingRow
            v-slot="p"
            :layout="Under"
            title="Sfondo ai lati del gioco"
            desc="Cosa vedi negli spazi vuoti quando il gioco non riempie lo schermo."
            :modified="surroundModified"
            @reset="((v.surround = 'black'), (surroundModified = false))"
          >
            <ChoiceGroup
              v-model="v.surround"
              :aria-labelledby="p.labelledby"
              :class="cards"
              @update:model-value="surroundModified = true"
            >
              <RadioGroupItem v-for="b in surrounds" :key="b.value" :value="b.value" as-child>
                <ChoiceCard :title="b.title" :text="b.text">
                  <template #media><span :class="['block size-full', b.media]" /></template>
                </ChoiceCard>
              </RadioGroupItem>
            </ChoiceGroup>
          </SettingRow>
          <SettingRow
            :layout="Under"
            title="Cartelle dei giochi"
            desc="EmuDome cerca i giochi in queste cartelle di questo dispositivo."
            badge="Solo su questo dispositivo"
          >
            <div :class="under">
              <List>
                <ListItem
                  v-for="f in folders"
                  :key="f.path"
                  as="div"
                  :icon="Folder"
                  :title="f.path"
                  :sub="f.count"
                >
                  <template #trail>
                    <Button
                      :emphasis="ButtonEmphasis.Low"
                      :size="ButtonSize.Small"
                      :icon="X"
                      :label="`Togli ${f.path}`"
                      @click="folders = folders.filter(x => x.path !== f.path)"
                    />
                  </template>
                </ListItem>
                <EmptyState
                  v-if="folders.length === 0"
                  :shape="EmptyStateShape.Compact"
                  title="Nessuna cartella"
                  text="Aggiungi la cartella dove tieni i giochi."
                />
              </List>
              <div>
                <Button :size="ButtonSize.Small" :icon="FolderPlus" @click="noop"
                  >Aggiungi una cartella…</Button
                >
              </div>
            </div>
          </SettingRow>
          <SettingRow :layout="Under" title="Cartelle dei giochi (vuote)">
            <div :class="under">
              <List>
                <EmptyState
                  :shape="EmptyStateShape.Compact"
                  title="Nessuna cartella"
                  text="Aggiungi la cartella dove tieni i giochi."
                />
              </List>
              <div>
                <Button :size="ButtonSize.Small" :icon="FolderPlus" @click="noop"
                  >Aggiungi una cartella…</Button
                >
              </div>
            </div>
          </SettingRow>
        </List>
        <span :class="cap"
          >Card di scelta ed elenchi vanno sotto il testo, a tutta larghezza; le cartelle vuote sono
          un EmptyState compatto nella riga (togli le cartelle per vederlo)</span
        >
      </div>
    </div>

    <h3 :class="head">Scrivania · scelta multipla ordinata</h3>
    <div :class="row">
      <div :class="ex">
        <List :style="w(880)">
          <SettingRow
            v-slot="p"
            :layout="Under"
            title="Disposizioni da alternare"
            desc="Quelle che scorri con il pulsante dedicato o dal menu rapido, in quest’ordine."
          >
            <SettingOrder
              v-model="cycle"
              :options="layouts"
              title="Disposizioni da alternare"
              :labelledby="p.labelledby"
            />
          </SettingRow>
        </List>
        <span :class="cap"
          >Le voci scelte in fila, col numero d’ordine, senza fondo; «Modifica l’elenco» apre la
          scelta (Checkbox, «…» per spostarle)</span
        >
      </div>
    </div>

    <h3 :class="head">Scrivania · aspetto: tema e accento</h3>
    <div :class="row">
      <div :class="ex">
        <List :style="w(880)" data-accent="iris">
          <SettingRow v-slot="p" title="Tema" desc="Nero spegne i pixel sugli schermi OLED.">
            <Segmented v-model="v.theme" label="Tema" :aria-describedby="p.describedby">
              <SegmentedItem value="dark">Scuro</SegmentedItem>
              <SegmentedItem value="black">Nero</SegmentedItem>
              <SegmentedItem value="light">Chiaro</SegmentedItem>
            </Segmented>
          </SettingRow>
          <SettingRow
            v-slot="p"
            title="Colore d’accento"
            desc="Il colore di «Gioca» e «Riprendi» e dei segni di dove sei."
            :modified="accentModified"
            @reset="((v.accent = 'dome'), (accentModified = false))"
          >
            <Swatches
              v-model="v.accent"
              :options="accents"
              :labelledby="p.labelledby"
              :describedby="p.describedby"
              @update:model-value="accentModified = true"
            />
          </SettingRow>
        </List>
        <span :class="cap"
          >Cinque cerchi pieni del colore, quello scelto con la spunta; accanto, il suo nome. In
          questa lista l’accento è il Viola, anche nel segno «Modificato»</span
        >
      </div>
    </div>

    <h3 :class="head">Scrivania · stati</h3>
    <div :class="row">
      <div :class="ex">
        <List :style="w(820)">
          <SettingRow
            v-slot="p"
            title="Dimensione dell’immagine"
            desc="Pixel interi tiene tutti i pixel della stessa grandezza e lascia bordi ai lati."
          >
            <Segmented
              v-model="v.size"
              label="Dimensione dell’immagine"
              :aria-describedby="p.describedby"
            >
              <SegmentedItem v-for="s in sizes" :key="s.value" :value="s.value">{{
                s.label
              }}</SegmentedItem>
            </Segmented>
          </SettingRow>
        </List>
        <span :class="cap">Predefinita: niente segni</span>
      </div>
      <div :class="ex">
        <List :style="w(820)">
          <SettingRow
            v-slot="p"
            title="Dimensione dell’immagine"
            desc="Pixel interi tiene tutti i pixel della stessa grandezza e lascia bordi ai lati."
            :modified="sizeModified"
            @reset="sizeModified = false"
          >
            <Segmented
              v-model="v.size"
              label="Dimensione dell’immagine"
              :aria-describedby="p.describedby"
              @update:model-value="sizeModified = true"
            >
              <SegmentedItem v-for="s in sizes" :key="s.value" :value="s.value">{{
                s.label
              }}</SegmentedItem>
            </Segmented>
          </SettingRow>
        </List>
        <span :class="cap"
          >Cambiata a questo livello: «Modificato» e «Ripristina». Il controllo non si sposta quando
          compaiono</span
        >
      </div>
      <div :class="ex">
        <List :style="w(820)">
          <SettingRow
            v-slot="p"
            title="Dimensione dell’immagine"
            desc="Pixel interi tiene tutti i pixel della stessa grandezza e lascia bordi ai lati."
            inherited="Nintendo DS"
          >
            <Segmented
              v-model="v.size"
              label="Dimensione dell’immagine"
              :aria-describedby="p.describedby"
            >
              <SegmentedItem v-for="s in sizes" :key="s.value" :value="s.value">{{
                s.label
              }}</SegmentedItem>
            </Segmented>
          </SettingRow>
        </List>
        <span :class="cap"
          >Ereditata: da quale livello arriva il valore (qui, a livello Gioco, da «Nintendo
          DS»)</span
        >
      </div>
      <div :class="ex">
        <List :style="w(820)">
          <SettingRow
            v-slot="p"
            title="Dimensione dell’immagine"
            desc="Pixel interi tiene tutti i pixel della stessa grandezza e lascia bordi ai lati."
            modified
            reset-to="Tutti i giochi"
            @reset="noop"
          >
            <Segmented
              model-value="fill"
              label="Dimensione dell’immagine"
              :aria-describedby="p.describedby"
            >
              <SegmentedItem v-for="s in sizes" :key="s.value" :value="s.value">{{
                s.label
              }}</SegmentedItem>
            </Segmented>
          </SettingRow>
        </List>
        <span :class="cap"
          >Cambiata a livello Console o Gioco: si torna al primo livello sopra che ha un
          valore</span
        >
      </div>
      <div :class="ex">
        <List :style="w(820)">
          <SettingRow
            v-slot="p"
            title="Tema"
            desc="Nero spegne i pixel sugli schermi OLED."
            locked="Vale per tutti i giochi: si cambia da «Tutti i giochi»."
          >
            <Segmented model-value="dark" label="Tema" :aria-describedby="p.describedby">
              <SegmentedItem v-for="t in themes" :key="t.value" :value="t.value" disabled>{{
                t.label
              }}</SegmentedItem>
            </Segmented>
          </SettingRow>
          <SettingRow
            v-slot="p"
            title="Velocità del processore emulato"
            desc="Più alta per i giochi che rallentano."
            locked="Non disponibile su questa console: il suo emulatore non ha questa opzione."
          >
            <Slider v-model="v.cpu" value-text="100 %" :labelledby="p.labelledby" disabled />
          </SettingRow>
        </List>
        <span :class="cap"
          >Bloccata a questo livello: nome in ink-muted, controllo a opacity-muted, il perché
          pieno</span
        >
      </div>
      <div :class="ex">
        <List :style="w(820)">
          <SettingRow
            v-slot="p"
            highlighted
            title="Dimensione dell’immagine"
            desc="Pixel interi tiene tutti i pixel della stessa grandezza e lascia bordi ai lati."
          >
            <Segmented
              v-model="v.size"
              label="Dimensione dell’immagine"
              :aria-describedby="p.describedby"
            >
              <SegmentedItem v-for="s in sizes" :key="s.value" :value="s.value">{{
                s.label
              }}</SegmentedItem>
            </Segmented>
          </SettingRow>
        </List>
        <span :class="cap"
          >Riga evidenziata (arrivo dalla ricerca): l’anello sulla riga intera</span
        >
      </div>
    </div>

    <h3 :class="head">Scrivania · riepilogo nei dettagli del gioco</h3>
    <div :class="row">
      <div :class="ex">
        <List :style="w(560)">
          <SettingRow
            title="Proporzioni"
            value="16:9 allargato"
            origin="Per tutti i giochi Game Boy Advance: 4:3"
            reset-to="Game Boy Advance"
            @reset="noop"
          />
          <SettingRow
            title="Riavvolgimento"
            value="Disattivo"
            origin="Per tutti i giochi: Attivo"
            reset-to="Tutti i giochi"
            @reset="noop"
          />
          <SettingRow
            title="Effetto schermo"
            value="CRT curvo con bagliore e maschera d’ombra"
            origin="Per tutti i giochi Game Boy Advance: Nessuno"
            reset-to="Game Boy Advance"
            @reset="noop"
          />
        </List>
        <span :class="cap"
          >Solo ciò che il gioco ha di suo: il valore sotto il nome, da dove viene quello sopra, e
          il bottone per tornarci</span
        >
      </div>
    </div>
  </section>

  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="phone">
          <List :class="flat">
            <SettingRow
              v-slot="p"
              as="label"
              :layout="Keep"
              title="Vibrazione"
              desc="Quando premi i controlli touch."
            >
              <Switch
                :id="p.controlId"
                v-model="v.vibrate"
                :labelledby="p.labelledby"
                :describedby="p.describedby"
              />
            </SettingRow>
            <SettingRow
              v-slot="p"
              title="Dimensione dell’immagine"
              desc="Pixel interi tiene tutti i pixel della stessa grandezza e lascia bordi ai lati."
              :modified="sizeModified"
              @reset="sizeModified = false"
            >
              <Segmented
                v-model="v.size"
                label="Dimensione dell’immagine"
                :aria-describedby="p.describedby"
                @update:model-value="sizeModified = true"
              >
                <SegmentedItem v-for="s in sizes" :key="s.value" :value="s.value">{{
                  s.label
                }}</SegmentedItem>
              </Segmented>
            </SettingRow>
            <ListItem
              title="Lingua"
              :sub="nameOf(languages, v.lang)"
              :trail="ListItemTrail.Page"
              @click="noop"
            />
            <SettingRow v-slot="p" title="Volume" desc="Volume dei giochi.">
              <Slider v-model="v.volume" :value-text="`${v.volume} %`" :labelledby="p.labelledby" />
            </SettingRow>
          </List>
        </div>
        <span :class="cap"
          >Il controllo va sotto, a tutta larghezza; Switch e Button restano accanto; la Select
          diventa una riga che apre il foglio</span
        >
      </div>
      <div :class="ex">
        <div :class="phone">
          <List :class="flat">
            <SettingRow
              title="Effetto schermo"
              value="CRT curvo con bagliore e maschera d’ombra"
              origin="Per tutti i giochi Game Boy Advance: Nessuno"
              reset-to="Game Boy Advance"
              @reset="noop"
            />
          </List>
        </div>
        <span :class="cap">Il riepilogo è uguale: il valore intero, sotto il nome</span>
      </div>
      <div :class="ex">
        <div :class="phone">
          <List :class="flat">
            <SettingRow
              v-slot="p"
              title="Colore d’accento"
              desc="Il colore di «Gioca» e «Riprendi» e dei segni di dove sei."
            >
              <Swatches
                v-model="v.accentPhone"
                :options="accents"
                :labelledby="p.labelledby"
                :describedby="p.describedby"
              />
            </SettingRow>
          </List>
        </div>
        <span :class="cap"
          >Sul telefono i cerchi vanno sotto e sono grandi quanto l’area di tocco</span
        >
      </div>
    </div>
  </section>

  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <List :style="w(1100)">
          <SettingRow
            v-slot="p"
            title="Dimensione dell’immagine"
            desc="Pixel interi tiene tutti i pixel della stessa grandezza e lascia bordi ai lati."
            :modified="sizeModified"
            @reset="sizeModified = false"
          >
            <Segmented
              v-model="v.size"
              label="Dimensione dell’immagine"
              :aria-describedby="p.describedby"
              @update:model-value="sizeModified = true"
            >
              <SegmentedItem
                v-for="s in sizes"
                :key="s.value"
                :value="s.value"
                :data-nav-focus="s.value === 'int' ? '' : undefined"
                >{{ s.label }}</SegmentedItem
              >
            </Segmented>
          </SettingRow>
          <SettingRow
            v-slot="p"
            as="label"
            :layout="Keep"
            title="Mostra i fotogrammi al secondo"
            desc="Un contatore in un angolo dello schermo."
          >
            <Switch
              :id="p.controlId"
              v-model="v.fps"
              :labelledby="p.labelledby"
              :describedby="p.describedby"
            />
          </SettingRow>
        </List>
        <span :class="cap"
          >Il focus è sul controllo, l’anello si disegna sulla riga; la croce sinistra e destra
          cambia il valore, su e giù cambiano riga; X ripristina</span
        >
      </div>
      <div :class="ex">
        <List :style="w(1100)" data-accent="cobalt">
          <SettingRow
            v-slot="p"
            title="Colore d’accento"
            desc="Il colore di «Gioca» e «Riprendi» e dei segni di dove sei."
            :modified="accentModified"
            @reset="((v.accentTv = 'dome'), (accentModified = false))"
          >
            <Swatches
              v-model="v.accentTv"
              :options="accents"
              :labelledby="p.labelledby"
              :describedby="p.describedby"
              @update:model-value="accentModified = true"
            />
          </SettingRow>
        </List>
        <span :class="cap"
          >In TV la croce a sinistra e a destra cambia colore, come nel Segmented; il focus resta
          sul cerchio e l’anello si disegna sulla riga</span
        >
      </div>
      <div :class="ex">
        <List :style="w(1100)">
          <SettingRow
            v-slot="p"
            title="Lingua"
            desc="La lingua di EmuDome. I giochi restano nella loro lingua."
          >
            <Select
              v-model="v.lang"
              :options="languages"
              :labelledby="p.labelledby"
              :aria-describedby="p.describedby"
            />
          </SettingRow>
          <SettingRow v-slot="p" title="Nome utente" desc="Il nome che i giochi vedono.">
            <Input
              v-model="v.name"
              :aria-labelledby="p.labelledby"
              :aria-describedby="p.describedby"
            />
          </SettingRow>
          <SettingRow v-slot="p" title="Volume" desc="Volume dei giochi.">
            <Slider v-model="v.volume" :value-text="`${v.volume} %`" :labelledby="p.labelledby" />
          </SettingRow>
        </List>
        <span :class="cap"
          >Select, Input e Slider sotto il nome, a tutta larghezza: un solo anello, sulla riga (non
          nel Kit: le righe che la scheda elenca, per vederle in TV)</span
        >
      </div>
    </div>
  </section>
  <!-- Ridisegno 2 · 03 (DS.md «Select · SettingRow»; frames a09-007, a11-005, a11-013): in every
       density, the density chosen at the top. -->
  <section :class="block">
    <h3 :class="head">Ridisegno 2 · 03: go · Modificato · Chi vince · is-found · still</h3>
    <div :class="row">
      <div :class="ex">
        <List class="w-xl">
          <SettingRow
            v-slot="p"
            title="Effetto schermo"
            desc="Come appare l’immagine del gioco."
            go="Schermi e immagine"
            modified
            override="Pocket Quest Advance usa «Nessun effetto»."
          >
            <Select
              v-model="v.lang"
              :options="languages"
              :labelledby="p.labelledby"
              :aria-describedby="p.describedby"
            />
          </SettingRow>
          <SettingRow
            v-slot="p"
            as="label"
            :layout="Keep"
            title="Mostra gli FPS"
            desc="Un contatore in un angolo."
            :highlighted="found"
          >
            <Switch
              :id="p.controlId"
              v-model="v.fps"
              :labelledby="p.labelledby"
              :describedby="p.describedby"
            />
          </SettingRow>
          <SettingRow
            title="Copertine generate"
            desc="Per i giochi senza copertina."
            soon
            still="Colore e titolo"
          />
          <!-- Ridisegno 2 · 06: the `desc` slot (the first run's «3 salvataggi importati»). -->
          <SettingRow title="DeSmuME">
            <template #desc><Folder aria-hidden="true" /> 3 salvataggi importati</template>
            <template #default="p">
              <Button :size="ButtonSize.Small" :aria-describedby="p.describedby" @click="() => {}"
                >Scegli un’altra cartella…</Button
              >
            </template>
          </SettingRow>
        </List>
        <Button :size="ButtonSize.Small" @click="refind">Arriva da una ricerca</Button>
        <span :class="cap"
          >go (ed-setting--go) · modified (danger) · override (ed-setting__override) · highlighted
          (is-found, 2 s) · still (spenta con valore)</span
        >
      </div>
    </div>
  </section>
</template>
