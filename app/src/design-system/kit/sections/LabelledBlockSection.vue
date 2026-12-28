<script setup lang="ts">
// Kit «LabelledBlock» (project/components/LabelledBlock/preview.html): only the title, a Link on
// the right, an aside, a note under the title, no head, a long title in a narrow column; the
// phone's Link. Each sample only at its own density.
import { CloudUpload, RefreshCw, SlidersHorizontal, Upload } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Card } from '@/design-system/components/card'
import { Kbd, KbdRow, KbdShape } from '@/design-system/components/kbd'
import { BlockSub, LabelledBlock, Note, Preview } from '@/design-system/components/labelled-block'
import { Link, LinkPlacement } from '@/design-system/components/link'
import { HowTo, List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { ModCount } from '@/design-system/components/setting-row'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const grid = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const size = (w: number) => ({ width: `${w}px` })
const go = () => {}
// Ridisegno 2 · 03: «Come funziona» (fake words).
const howto = [
  { icon: CloudUpload, text: 'Quando chiudi un gioco, i salvataggi vanno su Drive.' },
  { icon: RefreshCw, text: 'Quando apri un gioco, EmuDome prende la copia più recente.' },
  { icon: SlidersHorizontal, text: 'Le impostazioni restano su ogni dispositivo.' },
]
</script>

<template>
  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="grid">
      <div :class="ex">
        <div :style="size(340)">
          <LabelledBlock title="Salvataggio del gioco">
            <Card>
              <p class="m-0 text-body text-ink">Ultima modifica: Oggi, 21:14 · 32 kB</p>
              <div class="mt-1 flex gap-2">
                <Button :size="ButtonSize.Small" :icon="Upload" @click="go">Esporta…</Button>
              </div>
            </Card>
          </LabelledBlock>
        </div>
        <span :class="cap">Solo il titolo</span>
      </div>
      <div :class="ex">
        <div :style="size(340)">
          <LabelledBlock title="Salvataggi rapidi">
            <template #link>
              <Link :placement="LinkPlacement.Standalone" @click="go">Tutti gli slot</Link>
            </template>
            <List>
              <ListItem title="Slot 1" sub="Oggi, 21:10" :trail="ListItemTrail.Page" />
              <ListItem title="Slot 2" sub="Ieri, 22:10" :trail="ListItemTrail.Page" />
            </List>
          </LabelledBlock>
        </div>
        <span :class="cap">Con un Link a destra, da solo</span>
      </div>
      <div :class="ex">
        <div :style="size(340)">
          <LabelledBlock title="I più usati" aside="Valgono per tutti i giochi">
            <List>
              <ListItem
                title="Effetto schermo"
                sub="Effetti dello schermo"
                value="CRT curvo"
                :trail="ListItemTrail.Page"
              />
            </List>
          </LabelledBlock>
        </div>
        <span :class="cap">Con una nota a destra</span>
      </div>
      <div :class="ex">
        <div :style="size(340)">
          <LabelledBlock
            title="Scorciatoie da ricordare"
            note="Tieni premuto L3 e premi un pulsante."
          >
            <List>
              <ListItem as="div" title="Salva nello slot rapido">
                <template #lead>
                  <KbdRow
                    ><Kbd :shape="KbdShape.Shoulder">L3</Kbd
                    ><Kbd :shape="KbdShape.Shoulder">R</Kbd></KbdRow
                  >
                </template>
              </ListItem>
            </List>
          </LabelledBlock>
        </div>
        <span :class="cap">Con una nota sotto il titolo</span>
      </div>
      <div :class="ex">
        <div :style="size(340)">
          <LabelledBlock title="Tutti gli slot" hide-title>
            <List>
              <ListItem title="Slot 1" sub="Oggi, 21:10" :trail="ListItemTrail.Page" />
              <ListItem title="Slot 2" sub="Ieri, 22:10" :trail="ListItemTrail.Page" />
              <ListItem title="Slot 3" sub="3 nov, 09:05" :trail="ListItemTrail.Page" />
            </List>
          </LabelledBlock>
        </div>
        <span :class="cap">Senza testata: il titolo resta per il lettore di schermo</span>
      </div>
      <!-- Ridisegno 2 · 08: no title shown, its note kept (the game details' «Trucchi»). -->
      <div :class="ex">
        <div :style="size(340)">
          <LabelledBlock
            title="Codici trucco"
            hide-title
            note="Qui aggiungi e modifichi i codici. Mentre giochi puoi solo attivarli o disattivarli."
          >
            <List>
              <ListItem title="Monete infinite" sub="2 righe" :trail="ListItemTrail.Page" />
            </List>
          </LabelledBlock>
        </div>
        <span :class="cap">Senza titolo, con la frase in testa</span>
      </div>
      <div :class="ex">
        <div :style="size(260)">
          <LabelledBlock
            title="Levette, grilletti e vibrazione del controller"
            note="Valgono per tutti i giochi."
          >
            <List>
              <ListItem title="Zona morta" value="15%" :trail="ListItemTrail.Page" />
              <ListItem title="Vibrazione" value="Attiva" :trail="ListItemTrail.Page" />
            </List>
          </LabelledBlock>
        </div>
        <span :class="cap">Titolo e nota lunghi in una colonna stretta: vanno a capo</span>
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Touch" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="ex">
      <div :style="size(360)">
        <LabelledBlock title="Salvataggi rapidi">
          <template #link>
            <Link :placement="LinkPlacement.Standalone" @click="go">Tutti gli slot</Link>
          </template>
          <List>
            <ListItem title="Slot 1" sub="Oggi, 21:10" :trail="ListItemTrail.Page" />
            <ListItem title="Slot 2" sub="Ieri, 22:10" :trail="ListItemTrail.Page" />
          </List>
        </LabelledBlock>
      </div>
      <span :class="cap">Il Link a destra ha l’area di tocco 48</span>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Tv" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="ex">
      <div :style="size(720)">
        <LabelledBlock title="I più usati" aside="Valgono per tutti i giochi">
          <List>
            <ListItem
              title="Effetto schermo"
              sub="Effetti dello schermo"
              value="CRT curvo"
              :trail="ListItemTrail.Page"
            />
          </List>
        </LabelledBlock>
      </div>
      <span :class="cap">In TV la nota a destra scende sotto il titolo</span>
    </div>
  </section>
  <!-- Ridisegno 2 · 03: the page blocks at the density chosen at the top. -->
  <section :class="block">
    <h3 :class="head">Ridisegno 2 · 03: blocchi di pagina</h3>
    <div :class="grid">
      <div :class="ex">
        <div :style="size(420)">
          <LabelledBlock title="I tuoi giochi">
            <template #actions>
              <Button
                :emphasis="ButtonEmphasis.Low"
                :icon="SlidersHorizontal"
                label="Ordina e filtra"
                @click="go"
              />
            </template>
            <p class="m-0 text-body text-ink-muted">…</p>
          </LabelledBlock>
        </div>
        <span :class="cap">ed-block__actions</span>
      </div>
      <div :class="ex">
        <div :style="size(420)">
          <LabelledBlock title="Salvataggio del gioco">
            <BlockSub
              v-slot="{ titleId }"
              title="Backup"
              note="EmuDome fa un backup quando apri il gioco e prima di ogni importazione, se il salvataggio è cambiato."
            >
              <List :aria-labelledby="titleId">
                <ListItem as="div" title="Ieri, 12:06" sub="Avvio del gioco" />
              </List>
            </BlockSub>
          </LabelledBlock>
        </div>
        <span :class="cap">ed-block__sub + ed-block__subtitle</span>
      </div>
      <div :class="ex">
        <div :style="size(420)">
          <Note warning
            >Un trucco può rovinare il salvataggio. Prima di attivarlo, fai un salvataggio
            rapido.</Note
          >
        </div>
        <span :class="cap">ed-note--warning</span>
      </div>
      <div :class="ex">
        <div :style="size(280)">
          <Preview title="Anteprima" src="" alt="LCD morbido">
            <b>LCD morbido</b> · Schermo LCD, smussatura leggera, pixel interi.
          </Preview>
        </div>
        <span :class="cap">ed-preview (immagine vuota nel Kit)</span>
      </div>
      <div :class="ex">
        <ModCount :count="2" />
        <span :class="cap">ed-modcount</span>
      </div>
      <div :class="ex">
        <div :style="size(640)">
          <HowTo :items="howto" />
        </div>
        <span :class="cap">ed-howto: due colonne su computer e TV, una riga a fuoco in TV</span>
      </div>
    </div>
  </section>
</template>
