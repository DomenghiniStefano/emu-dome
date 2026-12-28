<script setup lang="ts">
// Kit «Card» (project/components/Card/preview.html), block by block: the card, the choice card
// with a preview and in rows, the data card, per density. The choice cards are Reka radios
// (`as-child`) in a ChoiceGroup, as a screen writes them: the d-pad moves, A chooses. Hover cannot
// be drawn at rest; the focus is drawn with `data-nav-focus` and `?nav` on the page's URL.
import { Archive, Download, Gamepad2, Keyboard, Upload } from '@lucide/vue'
import { RadioGroupItem } from 'reka-ui'
import { reactive } from 'vue'
import { Badge } from '@/design-system/components/badge'
import { Button, ButtonSize } from '@/design-system/components/button'
import {
  Card,
  CardFacts,
  CardText,
  CardTextKind,
  CardTitle,
  CardTitleKind,
  ChoiceCard,
  ChoiceCardLayout,
  ChoiceGroup,
  ChoiceRows,
  ChoicesColumns,
} from '@/design-system/components/card'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const phone = 'w-xs rounded-lg bg-surface p-4'
const { Row } = ChoiceCardLayout

const backgrounds = [
  { value: 'black', title: 'Nero', text: 'Niente distrazioni', media: 'bg-letterbox' },
  {
    value: 'cover',
    title: 'Colore della copertina',
    text: 'Una sfumatura presa dalla copertina',
    media: 'bg-cover-generated',
  },
  {
    value: 'blur',
    title: 'Gioco sfocato',
    text: 'Il gioco ingrandito e sfocato',
    media: 'haze opacity-100',
  },
]
const devices = [
  {
    value: 'pad',
    title: 'GamePad Ultra 2C Wireless Controller',
    text: 'USB · batteria 80 %',
    icon: Gamepad2,
  },
  { value: 'classic', title: 'Pad Classico', text: 'Bluetooth', icon: Gamepad2 },
  { value: 'keys', title: 'Tastiera', text: 'Sempre disponibile', icon: Keyboard },
]
const gba = [
  { label: 'Regione', value: 'Europa' },
  { label: 'Versione', value: '1.0' },
  { label: 'Codice del gioco', value: 'BPQE', code: true },
  { label: 'Impronta (SHA-1)', value: '3f0a91c2d4e5b6a7980112233445566778899aab', code: true },
  { label: 'Motore di emulazione', value: 'mGBA' },
]
const gb = [
  { label: 'Impronta (SHA-1)', value: '00112233445566778899aabbccddeeff00112233', code: true },
  { label: 'Motore di emulazione', value: 'mGBA' },
]
const n3ds = [
  { label: 'Regione', value: 'Tutto il mondo' },
  { label: 'Versione', value: '1040' },
  { label: 'Codice del gioco', value: 'CTR-P-AMRP', code: true },
  { label: 'ID del titolo', value: '0004000000155A00', code: true },
  { label: 'Motore di emulazione', value: 'Azahar' },
]
// Ridisegno 26: choice cards that are checkboxes, a picture told by its caption alone.
const shots = reactive([true, false])
// Ridisegno 2 · 03: an effect's preview stand-in (the package's fx-*.png are not in the repo).
const shot =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 3 2'%3E%3Cpath fill='%232f5d8a' d='M0 0h3v2H0z'/%3E%3Cpath fill='%23faa40f' d='M1 1h1v1H1z'/%3E%3C/svg%3E"
const effects = [
  { value: 'none', title: 'Pixel netti', text: 'Senza effetti, pixel nitidi', soft: false },
  { value: 'soft', title: 'Morbidi', text: 'Bordi smussati', soft: true },
  { value: 'lcd', title: 'LCD', text: 'La griglia dello schermo', soft: false },
  { value: 'crt', title: 'CRT', text: 'Le righe di un televisore', soft: false },
]
</script>

<template>
  <section :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Card class="w-xs">
          <CardTitle as="h4">Cartelle dei giochi</CardTitle>
          <CardText>2 cartelle · 48 giochi</CardText>
        </Card>
        <span :class="cap">Card: superficie del Banco, senza bordo</span>
      </div>
      <div :class="ex">
        <Card class="w-xs">
          <CardTitle as="h4">Controller</CardTitle>
          <Card><CardText>GamePad Ultra 2C · collegato</CardText></Card>
        </Card>
        <span :class="cap">Una card dentro una card (DS v2: stessa superficie)</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scelta con anteprima · Scrivania</h3>
    <div :class="ex">
      <ChoiceGroup
        default-value="cover"
        aria-label="Sfondo ai lati del gioco"
        class="grid w-4xl grid-cols-4 items-stretch gap-3"
      >
        <RadioGroupItem v-for="(b, i) in backgrounds" :key="b.value" :value="b.value" as-child>
          <ChoiceCard :title="b.title" :text="b.text" :data-nav-focus="i === 2 ? '' : undefined">
            <template #media><span :class="['block size-full', b.media]" /></template>
          </ChoiceCard>
        </RadioGroupItem>
        <RadioGroupItem value="mine" disabled as-child>
          <ChoiceCard title="Immagine tua">
            <template #media><span class="block size-full bg-tonal-hover" /></template>
            <Badge>Prossimamente</Badge>
          </ChoiceCard>
        </RadioGroupItem>
      </ChoiceGroup>
      <span :class="cap">Con anteprima: scelta (spunta), focus, non disponibile</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scelta con anteprima · Telefono · data-density="touch"</h3>
    <div :class="ex" data-density="touch">
      <ChoiceGroup
        default-value="cover"
        aria-label="Sfondo ai lati del gioco"
        :class="[phone, 'grid grid-cols-2 gap-3']"
      >
        <RadioGroupItem value="black" as-child>
          <ChoiceCard title="Nero" text="Niente distrazioni">
            <template #media><span class="block size-full bg-letterbox" /></template>
          </ChoiceCard>
        </RadioGroupItem>
        <RadioGroupItem value="cover" as-child>
          <ChoiceCard title="Copertina" text="Dalla copertina">
            <template #media><span class="block size-full bg-cover-generated" /></template>
          </ChoiceCard>
        </RadioGroupItem>
      </ChoiceGroup>
      <span :class="cap">Due colonne</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scelta · TV · data-layout="tv"</h3>
    <div :class="ex" data-layout="tv">
      <ChoiceGroup
        default-value="faithful"
        aria-label="Preimpostazione"
        class="grid w-4xl grid-cols-2 items-stretch gap-6"
      >
        <RadioGroupItem value="faithful" as-child>
          <ChoiceCard title="Fedele all’originale" text="Pixel interi, effetto LCD" />
        </RadioGroupItem>
        <RadioGroupItem value="fast" as-child>
          <ChoiceCard
            title="Prestazioni massime"
            text="Salta fotogrammi, niente effetti"
            data-nav-focus
          />
        </RadioGroupItem>
      </ChoiceGroup>
      <span :class="cap">Raggio del campo TV, il focus staccato</span>
    </div>
  </section>

  <!-- Ridisegno 2 · 03: `ed-choices` (a11 «Schermi e immagine», Preset and Effetto). -->
  <section :class="block">
    <h3 :class="head">Scelte · ed-choices--5 · Scrivania</h3>
    <div :class="ex">
      <ChoiceGroup
        default-value="lcd"
        aria-label="Effetto schermo"
        :columns="ChoicesColumns.Five"
        class="w-4xl"
      >
        <RadioGroupItem v-for="f in effects" :key="f.value" :value="f.value" as-child>
          <ChoiceCard :title="f.title" :text="f.text" :shot="shot" :soft="f.soft" />
        </RadioGroupItem>
        <RadioGroupItem value="tv" disabled as-child>
          <ChoiceCard title="TV curva" :shot="shot" why="Serve il video nativo." />
        </RadioGroupItem>
      </ChoiceGroup>
      <span :class="cap"
        >Anteprima 3:2, scelta con bordo d’inchiostro 2 e spunta in accento, perché</span
      >
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scelte · ed-choices--3 · Scrivania</h3>
    <div :class="ex">
      <ChoiceGroup
        default-value="lcd"
        aria-label="Effetto schermo"
        :columns="ChoicesColumns.Three"
        class="w-lg"
      >
        <RadioGroupItem v-for="f in effects.slice(0, 3)" :key="f.value" :value="f.value" as-child>
          <ChoiceCard :title="f.title" :text="f.text" :shot="shot" :soft="f.soft" />
        </RadioGroupItem>
      </ChoiceGroup>
      <span :class="cap">Tre colonne</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scelte · Telefono · data-density="touch"</h3>
    <div :class="ex" data-density="touch">
      <div :class="phone">
        <ChoiceGroup
          default-value="crt"
          aria-label="Effetto schermo"
          :columns="ChoicesColumns.Four"
        >
          <RadioGroupItem v-for="f in effects" :key="f.value" :value="f.value" as-child>
            <ChoiceCard :title="f.title" :text="f.text" :shot="shot" :soft="f.soft" />
          </RadioGroupItem>
        </ChoiceGroup>
      </div>
      <span :class="cap">Striscia che scorre, la scelta in vista all’apertura</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scelta in riga · Scrivania</h3>
    <div :class="ex">
      <ChoiceGroup default-value="pad" aria-label="Controller da usare" as-child>
        <ChoiceRows class="w-4xl">
          <RadioGroupItem v-for="(d, i) in devices" :key="d.value" :value="d.value" as-child>
            <ChoiceCard
              :layout="Row"
              :icon="d.icon"
              :title="d.title"
              :text="d.text"
              :data-nav-focus="i === 2 ? '' : undefined"
            />
          </RadioGroupItem>
        </ChoiceRows>
      </ChoiceGroup>
      <span :class="cap"
        >Il controller scelto ha la spunta; il nome lungo si tronca, intero nel title; focus da
        tastiera sull’ultima</span
      >
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scelta in riga · Telefono · data-density="touch"</h3>
    <div :class="ex" data-density="touch">
      <ChoiceGroup default-value="pad" aria-label="Controller da usare" as-child>
        <ChoiceRows class="w-xs p-4">
          <RadioGroupItem v-for="d in devices" :key="d.value" :value="d.value" as-child>
            <ChoiceCard :layout="Row" :icon="d.icon" :title="d.title" :text="d.text" />
          </RadioGroupItem>
        </ChoiceRows>
      </ChoiceGroup>
      <span :class="cap">Uno sotto l’altro; il nome va su due righe prima dei puntini</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Scelta in riga · TV · data-layout="tv"</h3>
    <div :class="ex" data-layout="tv">
      <ChoiceGroup default-value="pad" aria-label="Controller da usare" as-child>
        <ChoiceRows class="w-6xl">
          <RadioGroupItem v-for="(d, i) in devices" :key="d.value" :value="d.value" as-child>
            <ChoiceCard
              :layout="Row"
              :icon="d.icon"
              :title="d.title"
              :text="d.text"
              :data-nav-focus="i === 1 ? '' : undefined"
            />
          </RadioGroupItem>
        </ChoiceRows>
      </ChoiceGroup>
      <span :class="cap"
        >Colonne da 480 e distanze TV; il nome su due righe; l’anello sulla card</span
      >
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Dati · Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <Card as="section" class="w-lg" aria-labelledby="kit-f83">
          <CardTitle id="kit-f83" :kind="CardTitleKind.Overline">File del gioco</CardTitle>
          <CardText :kind="CardTextKind.Value">Su questo computer</CardText>
          <CardText :kind="CardTextKind.Path"
            >D:/Giochi/gba/Pocket Quest Advance.gba · 8&nbsp;MB</CardText
          >
          <CardFacts :facts="gba" />
        </Card>
        <span :class="cap">GBA sul computer: codice e impronta a spaziatura fissa</span>
      </div>
      <div :class="ex">
        <Card as="section" class="w-lg" aria-labelledby="kit-f84">
          <CardTitle id="kit-f84" :kind="CardTitleKind.Overline">File del gioco</CardTitle>
          <CardText :kind="CardTextKind.Value">Su questo computer</CardText>
          <CardText :kind="CardTextKind.Path"
            >D:/Giochi/gb/The Extraordinarily Long Adventures of Captain Pixel and the Kingdom of
            Forgotten Cartridges.gb · 8&nbsp;MB</CardText
          >
          <CardFacts :facts="gb" />
        </Card>
        <span :class="cap">Solo i dati che ci sono; il percorso lungo va a capo dove serve</span>
      </div>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Dati · Scrivania · con azioni</h3>
    <div :class="ex">
      <Card as="section" class="w-lg" aria-labelledby="kit-gs1">
        <CardTitle id="kit-gs1" :kind="CardTitleKind.Overline">Salvataggio del gioco</CardTitle>
        <CardText :kind="CardTextKind.Value">Ultima modifica: Oggi, 21:14</CardText>
        <div class="mt-1 flex flex-wrap gap-2">
          <Button :size="ButtonSize.Small" :icon="Archive" @click="() => {}"
            >Mostra i backup</Button
          >
          <Button :size="ButtonSize.Small" :icon="Download" @click="() => {}">Importa…</Button>
          <Button :size="ButtonSize.Small" :icon="Upload" @click="() => {}">Esporta…</Button>
        </div>
      </Card>
      <span :class="cap">Una Card: quando è cambiato, e cosa farne. Tutte Medium</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Dati · Telefono · data-density="touch"</h3>
    <div :class="ex" data-density="touch">
      <Card as="section" class="w-xs" aria-labelledby="kit-f85">
        <CardTitle id="kit-f85" :kind="CardTitleKind.Overline">File del gioco</CardTitle>
        <CardText :kind="CardTextKind.Value">Su questo telefono</CardText>
        <CardText :kind="CardTextKind.Path"
          >/storage/emulated/0/Giochi/3ds/Mountain Ranger 3D.3ds · 2&nbsp;GB</CardText
        >
        <CardFacts :facts="n3ds" />
      </Card>
      <span :class="cap">L’etichetta sopra il valore</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Dati · TV · data-layout="tv"</h3>
    <div :class="ex" data-layout="tv">
      <Card as="section" class="w-4xl" aria-labelledby="kit-f86">
        <CardTitle id="kit-f86" :kind="CardTitleKind.Overline">File del gioco</CardTitle>
        <CardText :kind="CardTextKind.Value">Su questo computer</CardText>
        <CardText :kind="CardTextKind.Path"
          >D:/Giochi/gba/Pocket Quest Advance.gba · 8&nbsp;MB</CardText
        >
        <CardFacts :facts="gba" />
      </Card>
      <span :class="cap">Padding 32, testo caption TV</span>
    </div>
  </section>

  <!-- Ridisegno 26: choice cards that are checkboxes (Spazio › Screenshot). -->
  <section :class="block">
    <h3 :class="head">Scelta di più · senza titolo</h3>
    <div :class="ex">
      <div class="flex gap-4" role="group" aria-label="Pocket Quest Advance">
        <ChoiceCard
          v-for="(on, i) in shots"
          :key="i"
          class="w-xs"
          :checked="on"
          :aria-label="`Screenshot del ${i + 3} dicembre`"
          :text="`${i + 3} dic, 21:40`"
          @click="shots[i] = !on"
        >
          <template #media><span class="block size-full bg-cover-generated" /></template>
        </ChoiceCard>
      </div>
      <span :class="cap">checked: true · false; il nome in aria-label, solo la didascalia</span>
    </div>
  </section>
</template>
