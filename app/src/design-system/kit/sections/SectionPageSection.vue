<script setup lang="ts">
// Kit «SectionPage» (project/components/SectionPage/preview.html): the «pagina» width on the
// desktop, a page that grows inside what scrolls, the phone (its title in the shell's bar), TV.
// Each sample only at its own density. The stages' sizes are the card's.
import { ref } from 'vue'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { SectionPage, SectionPageWidth } from '@/design-system/components/section-page'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { SettingRow } from '@/design-system/components/setting-row'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const stage = 'flex overflow-hidden rounded-sm border border-dashed border-outline bg-bg'
const phone = 'flex flex-col overflow-hidden rounded-2xl border border-outline-variant bg-bg'
const phoneTitle = 'flex min-h-14 items-center px-4 text-title text-ink'
const size = (w: number) => ({ width: `${w}px` })
const scale = ref('integer')
</script>

<template>
  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="stage" :style="size(1100)">
          <SectionPage
            title="Video"
            lead="Come si vede il gioco. Valgono per tutti i giochi, salvo quelli cambiati per una console o un gioco."
            :width="SectionPageWidth.Page"
          >
            <LabelledBlock title="Immagine">
              <List>
                <SettingRow
                  v-slot="p"
                  title="Dimensione dell’immagine"
                  desc="Pixel interi tiene tutti i pixel della stessa grandezza."
                >
                  <Segmented v-model="scale" label="Dimensione" :aria-describedby="p.describedby">
                    <SegmentedItem value="fit">Adatta</SegmentedItem>
                    <SegmentedItem value="integer">Pixel interi</SegmentedItem>
                    <SegmentedItem value="fill">Riempi</SegmentedItem>
                  </Segmented>
                </SettingRow>
                <ListItem title="Effetto schermo" value="CRT curvo" :trail="ListItemTrail.Page" />
              </List>
            </LabelledBlock>
            <LabelledBlock title="Prestazioni" aside="Solo su questo dispositivo">
              <List>
                <ListItem
                  title="Salta i fotogrammi"
                  sub="Quando il computer non tiene il passo"
                  value="Automatico"
                  :trail="ListItemTrail.Page"
                />
              </List>
            </LabelledBlock>
          </SectionPage>
        </div>
        <span :class="cap"
          >Larghezza «pagina»: il contenuto si ferma a 896 (container-4xl) e la pagina scorre da
          sola. Titolo in title, una riga di presentazione facoltativa, poi i LabelledBlock</span
        >
      </div>
      <div :class="ex">
        <div :class="stage" :style="size(480)">
          <div class="flex w-full flex-col p-4">
            <SectionPage title="Pocket Quest Advance" grow>
              <LabelledBlock title="Salvataggio del gioco">
                <List>
                  <ListItem
                    title="Salvataggio del gioco"
                    sub="Oggi, 21:14 · 32 kB"
                    :trail="ListItemTrail.Page"
                  />
                  <ListItem title="Salvataggi rapidi" sub="3 slot" :trail="ListItemTrail.Page" />
                </List>
              </LabelledBlock>
              <LabelledBlock title="Impostazioni del gioco">
                <List>
                  <ListItem
                    title="Effetto schermo"
                    sub="Come in «Game Boy Advance»"
                    value="CRT curvo"
                    :trail="ListItemTrail.Page"
                  />
                </List>
              </LabelledBlock>
            </SectionPage>
          </div>
        </div>
        <span :class="cap"
          >Senza scorrimento suo (grow): cresce dentro chi scorre, come la scheda del gioco</span
        >
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Touch" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="phone" :style="size(360)">
          <div :class="phoneTitle" aria-hidden="true">Salvataggi</div>
          <SectionPage title="Salvataggi">
            <LabelledBlock title="Ultimi salvataggi">
              <List>
                <ListItem
                  title="Pocket Quest Advance"
                  sub="Oggi, 21:14 · 32 kB"
                  :trail="ListItemTrail.Page"
                />
                <ListItem
                  title="Pocket Quest DX"
                  sub="Ieri, 22:10 · 8 kB"
                  :trail="ListItemTrail.Page"
                />
              </List>
            </LabelledBlock>
            <LabelledBlock title="Copia su Google Drive">
              <List>
                <ListItem title="Ultima copia" sub="Oggi, 21:20" :trail="ListItemTrail.Page" />
              </List>
            </LabelledBlock>
          </SectionPage>
        </div>
        <span :class="cap"
          >Margine 16 ai lati, 12 sopra e sotto più l’area sicura. Il titolo sta nella barra in alto
          dell’AppShell, non nella pagina (qui disegnato sopra a mano)</span
        >
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Tv" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="stage" :style="size(1392)">
          <SectionPage title="Video" :width="SectionPageWidth.Page">
            <LabelledBlock title="Immagine">
              <List>
                <SettingRow
                  v-slot="p"
                  title="Dimensione dell’immagine"
                  desc="Pixel interi tiene tutti i pixel della stessa grandezza."
                >
                  <Segmented v-model="scale" label="Dimensione" :aria-describedby="p.describedby">
                    <SegmentedItem value="fit">Adatta</SegmentedItem>
                    <SegmentedItem value="integer">Pixel interi</SegmentedItem>
                    <SegmentedItem value="fill">Riempi</SegmentedItem>
                  </Segmented>
                </SettingRow>
                <ListItem title="Effetto schermo" value="CRT curvo" :trail="ListItemTrail.Page" />
              </List>
            </LabelledBlock>
          </SectionPage>
        </div>
        <span :class="cap">Margini TV, titolo 36, blocchi a 48</span>
      </div>
    </div>
  </section>

  <!-- Ridisegno 2 · 05: an inner page, its head the AppBar (none of the way back in TV). -->
  <section :class="block">
    <h3 :class="head">Pagina interna · back</h3>
    <div :class="ex">
      <div :class="stage" :style="size(360)">
        <SectionPage
          as="div"
          title="Salvataggi rapidi"
          lead="Scegli quelli da eliminare."
          back
          @back="() => {}"
        >
          <List>
            <ListItem title="Pocket Quest Advance" :checked="false" />
          </List>
        </SectionPage>
      </div>
      <span :class="cap"
        >back, as="div" dentro un’altra pagina: ed-appbar (Indietro tondo, titolo, azioni); in un
        AppShell sul telefono la barra della shell fa da AppBar; in TV Indietro non c’è</span
      >
    </div>
  </section>

  <!-- Ridisegno 24: a page that shows its own title on the phone with no way back (r11 «Ricerca
       nelle impostazioni» -p). -->
  <section :class="block">
    <h3 :class="head">Titolo proprio sul telefono · own-title</h3>
    <div :class="ex">
      <div :class="stage" :style="size(360)">
        <SectionPage as="div" title="Risultati per «sync»" own-title>
          <List>
            <ListItem title="Sincronizza i salvataggi" />
          </List>
        </SectionPage>
      </div>
      <span :class="cap">own-title: il titolo resta sul telefono, senza link indietro</span>
    </div>
  </section>
</template>
