<script setup lang="ts">
// Kit «Navigation» (project/components/Navigation/preview.html): the side bar on the desktop, the
// tab bar of the phone (upright, 360 and 320 wide; on its side a column on the left), the tabs at
// the top in TV with the keys' bar. Each sample only at its own density, the one chosen at the top
// of the page. Hover cannot be drawn at rest; the focus shows with `?nav` (`data-nav-focus` on the
// items the card draws focused). Picking a section moves the current one, as the shell will. The
// stages' sizes are the card's. In TV the first stage is a section of the page's scope whose L / R
// step its tabs, as the shell's scope does.
import { ref, useTemplateRef } from 'vue'
import { Bell, Library, Settings } from '@lucide/vue'
import {
  Navigation,
  NavigationEdge,
  type NavigationItem,
} from '@/design-system/components/navigation'
import { ButtonBar, ButtonHint } from '@/design-system/components/buttonbar'
import { Kbd, KbdShape } from '@/design-system/components/kbd'
import { useNavSection } from '@/nav'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const note = 'm-0 text-caption text-ink-muted'
const stage =
  'relative isolate flex flex-none overflow-hidden rounded-lg border border-outline-variant bg-bg'
const fake = 'flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden p-6'
const tiles = 'flex flex-wrap gap-4'
const tile = 'size-24 rounded-sm bg-surface-high'

// The package's sections (DS.md §4 «Navigation»): two on the desktop and in TV (`ed-nav--two`),
// three on the phone with the unread count on Notifiche.
const items: NavigationItem[] = [
  { id: 'library', label: 'Libreria', icon: Library },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]
const phone: NavigationItem[] = [
  { id: 'library', label: 'Libreria', icon: Library },
  { id: 'notices', label: 'Notifiche', icon: Bell, badge: 2 },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]
const phoneDot: NavigationItem[] = phone.map(i => (i.badge ? { ...i, badge: true } : i))
const current = ref('library')
const pick = (id: string) => (current.value = id)
const tvCurrent = ref('library')
const tvStage = ref<HTMLElement | null>(null)
const tvNav = useTemplateRef<InstanceType<typeof Navigation>>('tvNav')
useNavSection(tvStage, { tab: dir => tvNav.value?.step(dir) ?? false })
const size = (w: number, h?: number) => ({ width: `${w}px`, height: h ? `${h}px` : undefined })

/** The card draws this item focused (`is-focus`): marked once mounted, shown with `?nav`. */
function focusOn(root: unknown, index: number) {
  if (!(root instanceof HTMLElement)) return
  root
    .querySelectorAll<HTMLElement>('[data-slot="ed-nav__item"]')
    [index]?.setAttribute('data-nav-focus', '')
}
/** The TV stage: the section whose L / R step its tabs, drawn focused on Impostazioni. */
function tvStageRef(el: unknown) {
  tvStage.value = el instanceof HTMLElement ? el : null
  focusOn(el, 1)
}
</script>

<template>
  <p :class="note">
    Ogni esempio solo nella sua densità: scrivania, telefono (touch) o TV, da scegliere in alto.
  </p>
  <section v-if="kit.density === KitDensity.Desktop" :class="block">
    <h3 :class="head">Scrivania · barra laterale</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="stage" :style="size(960, 440)">
          <Navigation :items="items" :current="current" label="Sezioni" @pick="pick" />
          <div :class="fake" aria-hidden="true">
            <b class="block h-5 w-24 rounded-xs bg-surface-high" />
            <div :class="tiles"><i v-for="n in 10" :key="n" :class="tile" /></div>
          </div>
        </div>
        <span :class="cap"
          >Barra laterale larga 96, voci alte 64: icona e nome sotto; la sezione corrente ha il nome
          ink e l’icona sulla pillola selected</span
        >
      </div>
      <div :class="ex">
        <div :ref="el => focusOn(el, 1)" class="flex" :style="size(96, 360)">
          <Navigation :items="items" current="library" label="Sezioni" />
        </div>
        <span :class="cap"
          >Corrente (Libreria), focus (Impostazioni: anello staccato, nome ink)</span
        >
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Touch" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <div :ref="el => focusOn(el, 2)" :class="[stage, 'flex-col']" :style="size(392, 600)">
          <div :class="fake" aria-hidden="true">
            <b class="block h-5 w-24 rounded-xs bg-surface-high" />
            <div :class="tiles"><i v-for="n in 6" :key="n" :class="tile" /></div>
          </div>
          <Navigation :items="phone" current="library" label="Sezioni" />
        </div>
        <span :class="cap"
          >Tre voci, barra a schede in basso in glass-bar; badge rosso su Notifiche («Notifiche: 2
          da leggere»). Focus su Impostazioni</span
        >
      </div>
      <div :class="ex">
        <div :class="[stage, 'flex-col']" :style="size(320, 600)">
          <div :class="fake" aria-hidden="true">
            <b class="block h-5 w-24 rounded-xs bg-surface-high" />
            <div :class="tiles"><i v-for="n in 4" :key="n" :class="tile" /></div>
          </div>
          <Navigation :items="phoneDot" current="settings" label="Sezioni" />
        </div>
        <span :class="cap">Schermo largo 320; il punto senza numero (ed-nav__badge--dot)</span>
      </div>
      <div :class="ex">
        <div :class="stage" :style="size(300, 300)">
          <Navigation
            :items="phone"
            current="library"
            label="Sezioni"
            :edge="NavigationEdge.Left"
          />
          <div class="flex-1" />
        </div>
        <span :class="cap"
          >In orizzontale: colonna da 96, le tre voci raccolte al centro a 12 l’una dall’altra</span
        >
      </div>
    </div>
  </section>
  <section v-if="kit.density === KitDensity.Tv" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <div :ref="tvStageRef" :class="[stage, 'flex-col']" :style="size(1392, 720)">
          <div class="flex justify-center pt-layout-margin-y-tv pb-2">
            <Navigation
              ref="tvNav"
              :items="items"
              :current="tvCurrent"
              label="Sezioni"
              :keys="{ prev: 'L', next: 'R' }"
              @pick="id => (tvCurrent = id)"
            />
          </div>
          <div :class="[fake, 'px-layout-margin-tv']" aria-hidden="true">
            <b class="block h-5 w-24 rounded-xs bg-surface-high" />
            <div :class="tiles"><i v-for="n in 6" :key="n" :class="tile" /></div>
          </div>
          <div class="mb-layout-margin-y-tv">
            <ButtonBar label="Tasti">
              <ButtonHint><Kbd :shape="KbdShape.Face">A</Kbd><span>Apri</span></ButtonHint>
              <ButtonHint
                ><Kbd :shape="KbdShape.Face">B</Kbd><span>Torna al contenuto</span></ButtonHint
              >
            </ButtonBar>
          </div>
        </div>
        <span :class="cap"
          >Schede in alto, dentro il margine di 60; due schede (ed-nav--two), focus su Impostazioni
          mentre la corrente è Libreria: la barra dei tasti dice «A Apri · B Torna al
          contenuto»</span
        >
      </div>
    </div>
    <div :class="row">
      <div :class="ex">
        <div :ref="el => focusOn(el, 0)" class="flex justify-center py-4">
          <Navigation
            :items="items"
            current="library"
            label="Sezioni"
            :keys="{ prev: 'L', next: 'R' }"
          />
        </div>
        <span :class="cap">Focus sulla sezione corrente: la pillola resta, l’anello fuori</span>
      </div>
    </div>
  </section>
</template>
