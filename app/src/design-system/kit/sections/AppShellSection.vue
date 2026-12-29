<script setup lang="ts">
// Kit «AppShell» (project/components/AppShell/preview.html): the frame outside the game at each
// density, with a settings page in it. The cover in front gives the haze its colours (written on
// the stage here, at run time by the app). Each sample only at its own density.
import { Bell, Library, Plus, Search, Settings } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { CloudState, CloudStatus } from '@/design-system/components/cloud-status'
import { ButtonBar, ButtonHint } from '@/design-system/components/buttonbar'
import { InputTrigger } from '@/design-system/components/input'
import { Kbd, KbdRow, KbdShape } from '@/design-system/components/kbd'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import {
  Navigation,
  NavigationEdge,
  type NavigationItem,
} from '@/design-system/components/navigation'
import { SectionPage, SectionPageWidth } from '@/design-system/components/section-page'
import { AppBar, AppShell } from '@/design-system/components/app-shell'
import { KitDensity, upright, useKit } from '@/design-system/kit/kitState'

const kit = useKit()

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const stage = 'flex overflow-hidden rounded-lg border border-outline-variant'
const fill = 'flex-1'

// Two sections on the desktop and in TV, three on the phone (package DS.md §4 «Navigation»).
const items: NavigationItem[] = [
  { id: 'library', label: 'Libreria', icon: Library },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]
const phone: NavigationItem[] = [
  { id: 'library', label: 'Libreria', icon: Library },
  { id: 'notices', label: 'Notifiche', icon: Bell, badge: 2 },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]
// The cover in front: Pocket Quest Advance's colours (fake data).
const cover = { '--cover-1': '#3d4a6d', '--cover-2': '#6d3d52', '--cover-3': '#3d6d5e' }
const size = (w: number, h: number) => ({ width: `${w}px`, height: `${h}px`, ...cover })
const go = () => {}
</script>

<template>
  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="stage" :style="size(1100, 560)">
          <AppShell :class="fill">
            <template #nav>
              <Navigation :items="items" current="settings" label="Sezioni" />
            </template>
            <template #bar>
              <InputTrigger placeholder="Cerca giochi, azioni e impostazioni" @click="go"
                ><KbdRow><Kbd>Ctrl</Kbd><Kbd>K</Kbd></KbdRow></InputTrigger
              >
            </template>
            <template #end>
              <CloudStatus
                :state="CloudState.Sync"
                :size="ButtonSize.Small"
                detail="sincronizzazione in corso"
                @click="go"
              />
              <Button
                :emphasis="ButtonEmphasis.Low"
                :size="ButtonSize.Small"
                :icon="Bell"
                label="Notifiche"
                @click="go"
              />
            </template>
            <SectionPage title="Impostazioni" :width="SectionPageWidth.Page">
              <LabelledBlock title="Generali">
                <List>
                  <ListItem title="Lingua" value="Come il sistema" :trail="ListItemTrail.Page" />
                  <ListItem
                    title="Cartelle dei giochi"
                    value="2 cartelle"
                    :trail="ListItemTrail.Page"
                  />
                </List>
              </LabelledBlock>
            </SectionPage>
          </AppShell>
        </div>
        <span :class="cap"
          >Barra laterale a tutta altezza; in alto la ricerca ovunque al centro e la campanella;
          sotto, la pagina che scorre da sola; la nebbia della copertina dietro la pagina</span
        >
      </div>
      <div :class="ex">
        <div :class="stage" :style="size(640, 120)">
          <AppBar title="Video" back :class="fill" @back="go">
            <CloudStatus :state="CloudState.Attention" :size="ButtonSize.Small" @click="go" />
            <CloudStatus :state="CloudState.Offline" :size="ButtonSize.Small" @click="go" />
          </AppBar>
        </div>
        <span :class="cap"
          >AppBar da sola (ed-appbar): Indietro 36, titolo, azioni in coda; stato del Cloud «da
          controllare» in arancio, poi «non raggiungibile» (offline)</span
        >
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Touch" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div v-if="upright(kit)" :class="ex">
        <div :class="stage" :style="size(360, 640)">
          <AppShell title="Impostazioni" :class="fill">
            <template #nav>
              <Navigation :items="phone" current="settings" label="Sezioni" />
            </template>
            <template #bar>
              <Button :emphasis="ButtonEmphasis.Low" :icon="Search" label="Cerca" @click="go" />
            </template>
            <SectionPage title="Impostazioni">
              <LabelledBlock title="Generali">
                <List>
                  <ListItem title="Lingua" value="Come il sistema" :trail="ListItemTrail.Page" />
                  <ListItem
                    title="Cartelle dei giochi"
                    value="2 cartelle"
                    :trail="ListItemTrail.Page"
                  />
                </List>
              </LabelledBlock>
            </SectionPage>
          </AppShell>
        </div>
        <span :class="cap"
          >In alto il titolo della pagina e la lente (44); la pagina scorre; in fondo la barra a tre
          schede con il badge su Notifiche</span
        >
      </div>
      <div v-if="upright(kit)" :class="ex">
        <div :class="stage" :style="size(360, 640)">
          <AppShell title="Libreria" game :class="fill">
            <template #nav>
              <Navigation :items="phone" current="library" label="Sezioni" />
            </template>
            <template #bar>
              <Button
                :emphasis="ButtonEmphasis.Low"
                :icon="Plus"
                label="Aggiungi giochi"
                @click="go"
              />
              <Button :emphasis="ButtonEmphasis.Low" :icon="Search" label="Cerca" @click="go" />
            </template>
            <template #end>
              <CloudStatus
                :state="CloudState.Ok"
                detail="sincronizzato oggi alle 11:06"
                @click="go"
              />
            </template>
            <SectionPage title="Libreria">
              <List>
                <ListItem title="Pocket Quest Advance" sub="GBA · 14 h" />
                <ListItem title="Dual Screen Tales" sub="DS · 40 h" />
                <ListItem title="Colour Runner DX" sub="GBC · 25 min" />
              </List>
            </SectionPage>
          </AppShell>
        </div>
        <span :class="cap"
          >Titolo, al massimo un’azione della pagina, la lente e la campanella; la barra nella luce
          del gioco (--game)</span
        >
      </div>
      <div :class="ex">
        <div :class="stage" :style="size(780, 360)">
          <AppShell title="Libreria" rail rail-end :class="fill">
            <template #nav>
              <Navigation
                :items="phone"
                current="library"
                label="Sezioni"
                :edge="NavigationEdge.Right"
              />
            </template>
            <SectionPage title="Libreria">
              <List>
                <ListItem title="Pocket Quest Advance" sub="GBA · 14 h" />
                <ListItem title="Dual Screen Tales" sub="DS · 40 h" />
              </List>
            </SectionPage>
          </AppShell>
        </div>
        <span :class="cap"
          >Ridisegno 2 · 05: orizzontale con la fotocamera a destra, la colonna sul suo lato
          (railEnd, NavigationEdge.Right)</span
        >
      </div>
      <div :class="ex">
        <div :class="stage" :style="size(780, 360)">
          <AppShell title="Controller e tastiera" back rail :class="fill" @back="go">
            <SectionPage title="Controller e tastiera">
              <List>
                <ListItem title="Controller" value="GamePad Ultra 2C" :trail="ListItemTrail.Page" />
                <ListItem title="Tastiera" :trail="ListItemTrail.Page" />
              </List>
            </SectionPage>
          </AppShell>
        </div>
        <span :class="cap"
          >Pagina interna (ed-appbar): Indietro tonale 44, titolo sulla stessa riga; niente
          Navigation, la pagina arriva al bordo e sfuma negli ultimi 24</span
        >
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Tv" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="ex">
      <div :class="stage" :style="size(1392, 783)">
        <AppShell device="GamePad Ultra 2C" :class="fill">
          <template #nav>
            <Navigation
              :items="items"
              current="settings"
              label="Sezioni"
              :keys="{ prev: 'L', next: 'R' }"
            />
          </template>
          <template #end>
            <CloudStatus :state="CloudState.Ok" />
          </template>
          <SectionPage title="Impostazioni" tab-title>
            <LabelledBlock title="Generali">
              <List>
                <ListItem title="Lingua" value="Come il sistema" :trail="ListItemTrail.Page" />
                <ListItem
                  title="Cartelle dei giochi"
                  value="2 cartelle"
                  :trail="ListItemTrail.Page"
                />
              </List>
            </LabelledBlock>
          </SectionPage>
          <template #hints>
            <ButtonBar label="Tasti">
              <ButtonHint><Kbd :shape="KbdShape.Face">A</Kbd><span>Scegli</span></ButtonHint>
              <ButtonHint><Kbd :shape="KbdShape.Face">Y</Kbd><span>Cerca</span></ButtonHint>
            </ButtonBar>
          </template>
        </AppShell>
      </div>
      <span :class="cap"
        >La testata: le schede con L / R al centro, a destra il controller collegato. Poi la pagina;
        in fondo la barra dei tasti. La nebbia passa sotto tutto il telaio</span
      >
    </div>
  </section>
</template>
