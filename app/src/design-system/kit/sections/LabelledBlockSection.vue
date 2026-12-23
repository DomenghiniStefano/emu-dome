<script setup lang="ts">
// Kit «LabelledBlock» (project/components/LabelledBlock/preview.html): only the title, a Link on
// the right, an aside, a note under the title, no head, a long title in a narrow column; the
// phone's Link. Each sample only at its own density.
import { Upload } from '@lucide/vue'
import { Button, ButtonSize } from '@/design-system/components/button'
import { Card } from '@/design-system/components/card'
import { Kbd, KbdRow, KbdShape } from '@/design-system/components/kbd'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { Link, LinkPlacement } from '@/design-system/components/link'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const grid = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const size = (w: number) => ({ width: `${w}px` })
const go = () => {}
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
</template>
