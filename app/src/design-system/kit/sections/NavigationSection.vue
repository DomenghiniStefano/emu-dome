<script setup lang="ts">
// Kit «Navigation» (project/components/Navigation/preview.html): the side bar on the desktop, the
// tab bar of the phone (upright, 360 and 320 wide; on its side a column on the camera's edge), the
// tabs at the top in TV with the keys' bar. Hover cannot be drawn at rest; the focus shows with
// `?nav` (`data-nav-focus` on the items the card draws focused). Picking a section moves the
// current one, as the shell will. The stages' sizes are the card's.
import { ref } from 'vue'
import { Cloud, Library, Save, Settings } from '@lucide/vue'
import {
  Navigation,
  NavigationEdge,
  type NavigationItem,
} from '@/design-system/components/navigation'
import { ButtonBar, ButtonHint } from '@/design-system/components/buttonbar'
import { Kbd, KbdShape } from '@/design-system/components/kbd'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-lg font-mono text-caption text-ink-faint'
const stage =
  'relative isolate flex flex-none overflow-hidden rounded-lg border border-outline-variant bg-bg'
const fake = 'flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden p-6'
const tiles = 'flex flex-wrap gap-4'
const tile = 'size-24 rounded-sm bg-surface-high'

const items: NavigationItem[] = [
  { id: 'library', label: 'Libreria', icon: Library },
  { id: 'saves', label: 'Salvataggi', icon: Save },
  { id: 'cloud', label: 'Cloud', icon: Cloud },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]
const current = ref('library')
const pick = (id: string) => (current.value = id)
const size = (w: number, h?: number) => ({ width: `${w}px`, height: h ? `${h}px` : undefined })

/** The card draws this item focused (`is-focus`): marked once mounted, shown with `?nav`. */
function focusOn(root: unknown, index: number) {
  if (!(root instanceof HTMLElement)) return
  root
    .querySelectorAll<HTMLElement>('[data-slot="nav__item"]')
    [index]?.setAttribute('data-nav-focus', '')
}
</script>

<template>
  <section :class="block">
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
        <div :ref="el => focusOn(el, 3)" class="flex" :style="size(96, 360)">
          <Navigation :items="items" current="library" label="Sezioni" />
        </div>
        <span :class="cap"
          >Corrente (Libreria), focus (Impostazioni: anello staccato, nome ink)</span
        >
      </div>
    </div>
  </section>
  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <div
          :ref="el => focusOn(el, 3)"
          :class="[stage, 'flex-col']"
          data-density="touch"
          :style="size(392, 600)"
        >
          <div :class="fake" aria-hidden="true">
            <b class="block h-5 w-24 rounded-xs bg-surface-high" />
            <div :class="tiles"><i v-for="n in 6" :key="n" :class="tile" /></div>
          </div>
          <Navigation :items="items" current="library" label="Sezioni" />
        </div>
        <span :class="cap"
          >Barra a schede in basso, in glass-bar, alta 56 più l’area sicura. Focus su
          Impostazioni</span
        >
      </div>
      <div :class="ex">
        <div :class="[stage, 'flex-col']" data-density="touch" :style="size(320, 600)">
          <div :class="fake" aria-hidden="true">
            <b class="block h-5 w-24 rounded-xs bg-surface-high" />
            <div :class="tiles"><i v-for="n in 4" :key="n" :class="tile" /></div>
          </div>
          <Navigation :items="items" current="library" label="Sezioni" />
        </div>
        <span :class="cap">Schermo largo 320: i quattro nomi entrano interi</span>
      </div>
      <div :class="ex" data-density="touch">
        <div :class="stage" :style="size(300, 220)">
          <Navigation
            :items="items.slice(0, 2)"
            current="library"
            label="Sezioni"
            :edge="NavigationEdge.Left"
          />
          <div class="flex-1" />
        </div>
        <span :class="cap"
          >In orizzontale: colonna da 96 sul lato della fotocamera (a sinistra)</span
        >
      </div>
      <div :class="ex" data-density="touch">
        <div :class="stage" :style="size(300, 220)">
          <div class="flex-1" />
          <Navigation
            :items="items.slice(0, 2)"
            current="library"
            label="Sezioni"
            :edge="NavigationEdge.Right"
          />
        </div>
        <span :class="cap">La fotocamera a destra</span>
      </div>
    </div>
  </section>
  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <div
          :ref="el => focusOn(el, 1)"
          :class="[stage, 'flex-col']"
          data-layout="tv"
          :style="size(1392, 720)"
        >
          <div class="flex justify-center pt-layout-margin-y-tv pb-2">
            <Navigation
              :items="items"
              current="library"
              label="Sezioni"
              :keys="{ prev: 'L', next: 'R' }"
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
          >Schede in alto, dentro il margine di 60; focus sulle schede (Salvataggi) mentre la
          corrente è Libreria: la barra dei tasti dice «A Apri · B Torna al contenuto»</span
        >
      </div>
    </div>
    <div :class="row">
      <div :class="ex">
        <div :ref="el => focusOn(el, 0)" class="flex justify-center py-4" data-layout="tv">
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
