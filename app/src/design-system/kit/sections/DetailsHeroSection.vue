<script setup lang="ts">
// Kit «DetailsHero» (project/components/DetailsHero/preview.html): the Scene on the desktop (a save
// to resume; a favourite; never played with a long name; the file gone), the phone's head and its
// band in the game's light (DS v2.1, dark and Chiaro), TV (the focus starts on «Riprendi», no way
// back), TV's Library head with the compact cover, and the centred scene that opens a game. Fake
// games; each sample only at its own density. The haze's colours are set on each head.
import { h, ref } from 'vue'
import { Image, Star } from '@lucide/vue'
import { DetailsHero, HeroForm } from '@/design-system/components/details-hero'
import { MenuItem } from '@/design-system/components/menu'
import { Progress } from '@/design-system/components/progress'
import { KitDensity, useKit } from '@/design-system/kit/kitState'
import { GAMES } from './gameSamples'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-xl font-mono text-caption text-ink-faint'
const frame = 'overflow-hidden rounded-lg'
const phone = 'w-90 overflow-hidden rounded-xl bg-bg outline outline-outline-variant'
const w = (px: number) => ({ width: `${px}px` })
const haze = (a: string, b: string, c: string) => ({
  '--cover-1': a,
  '--cover-2': b,
  '--cover-3': c,
})
const [pocket, , mountain, pixel, colour] = GAMES
const favourite = ref(false)
const last = ref('—')
// The «…» of every head but the first, whose items are written out below.
const HeroMenu = () => [
  h(MenuItem, { icon: Image }, () => 'Scegli la copertina…'),
  h(MenuItem, { icon: Star }, () => 'Nascondi dalla libreria'),
]
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania · la Scena</h3>
    <div :class="ex">
      <div :class="frame" :style="w(1000)">
        <DetailsHero
          :title="pocket!.title"
          :color="pocket!.color"
          :console-name="pocket!.console"
          :console="pocket!.short"
          meta="14 h 20 min di gioco · ultima partita: Oggi, 18:18"
          resume
          :favourite
          :style="haze('#2f5d8a', '#3d4a8c', '#2c6e78')"
          @back="last = 'Libreria'"
          @play="last = 'Riprendi'"
          @favourite="favourite = !favourite"
        >
          <template #menu>
            <MenuItem :icon="Image" @select="() => (last = 'Copertina')"
              >Scegli la copertina…</MenuItem
            >
            <MenuItem :icon="Star" @select="() => (last = 'Nascondi')"
              >Nascondi dalla libreria</MenuItem
            >
          </template>
        </DetailsHero>
      </div>
      <span :class="cap">Ultima azione: {{ last }}</span>
    </div>
    <div :class="row">
      <div :class="ex">
        <div :class="frame" :style="w(720)">
          <DetailsHero
            :title="mountain!.title"
            :color="mountain!.color"
            :console-name="mountain!.console"
            :console="mountain!.short"
            meta="3 h di gioco · ultima partita: 13 nov, 18:18"
            resume
            favourite
            :style="haze('#3a3a8a', '#5a3a8a', '#2f6a4a')"
            ><template #menu><HeroMenu /></template
          ></DetailsHero>
        </div>
        <span :class="cap">Nei preferiti: il cuore pieno e «Togli dai preferiti»</span>
      </div>
      <div :class="ex">
        <div :class="frame" :style="w(720)">
          <DetailsHero
            :title="pixel!.title"
            :color="pixel!.color"
            :console-name="pixel!.console"
            :console="pixel!.short"
            meta="Mai giocato"
            :style="haze('#2f6a4a', '#3a5a3a', '#2a6a6a')"
            ><template #menu><HeroMenu /></template
          ></DetailsHero>
        </div>
        <span :class="cap">Mai giocato: «Gioca»; il nome lungo va a capo, circa 28 caratteri</span>
      </div>
      <div :class="ex">
        <div :class="frame" :style="w(720)">
          <DetailsHero
            :title="colour!.title"
            :color="colour!.color"
            :console-name="colour!.console"
            :console="colour!.short"
            meta="25 min di gioco · ultima partita: 14 ott, 19:18"
            resume
            missing
            :style="haze('#7a3a2a', '#5a2a3a', '#6a4a2a')"
            ><template #menu><HeroMenu /></template
          ></DetailsHero>
        </div>
        <span :class="cap">Il file non si trova: copertina e nome spenti, il perché sotto</span>
      </div>
    </div>
  </section>

  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="phone">
          <DetailsHero
            :title="pocket!.title"
            :color="pocket!.color"
            :console-name="pocket!.console"
            :console="pocket!.short"
            meta="14 h 20 min di gioco · ultima partita: Oggi, 18:18"
            resume
            ><template #menu><HeroMenu /></template
          ></DetailsHero>
        </div>
        <span :class="cap"
          >Copertina accanto al nome; «Riprendi» largo, preferiti e «…» a icona</span
        >
      </div>
      <div v-for="theme in ['dark', 'light']" :key="theme" :class="ex">
        <div :class="phone" :data-theme="theme">
          <DetailsHero
            :title="pocket!.title"
            color="#2f5d8a"
            :console-name="pocket!.console"
            :console="pocket!.short"
            meta="3 h di gioco · ultima partita: ieri, 12:06"
            resume
            favourite
            :form="HeroForm.Game"
            ><template #menu><HeroMenu /></template
          ></DetailsHero>
        </div>
        <span :class="cap"
          >Fascia nella luce del gioco · {{ theme === 'light' ? 'Chiaro: surface' : 'Scuro' }}</span
        >
      </div>
    </div>
  </section>

  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV</h3>
    <div :class="ex">
      <div :class="frame" :style="w(1400)">
        <DetailsHero
          :title="pocket!.title"
          :color="pocket!.color"
          :console-name="pocket!.console"
          :console="pocket!.short"
          meta="14 h 20 min di gioco · ultima partita: Oggi, 18:18"
          resume
          :style="haze('#2f5d8a', '#3d4a8c', '#2c6e78')"
          ><template #menu><HeroMenu /></template
        ></DetailsHero>
      </div>
      <span :class="cap">Copertina 280; il focus parte da «Riprendi»; B torna alla libreria</span>
    </div>
    <div :class="ex">
      <div :class="frame" :style="w(1400)">
        <DetailsHero
          :title="mountain!.title"
          :color="mountain!.color"
          :console-name="mountain!.console"
          :console="mountain!.short"
          meta="3 h di gioco"
          compact
          resume
          :style="haze('#3a3a8a', '#5a3a8a', '#2f6a4a')"
          ><template #menu><HeroMenu /></template
        ></DetailsHero>
      </div>
      <span :class="cap">--hero-compact: la testata della Libreria, copertina 200</span>
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Al centro (avvio del gioco)</h3>
    <div :class="ex">
      <div :class="frame" :style="w(is(KitDensity.Touch) ? 360 : 720)">
        <DetailsHero
          :title="pocket!.title"
          :color="pocket!.color"
          :console-name="pocket!.console"
          :console="pocket!.short"
          meta="Avvio in corso"
          :form="HeroForm.Center"
          :style="haze('#2f5d8a', '#3d4a8c', '#2c6e78')"
        >
          <Progress label="Avvio del gioco" />
        </DetailsHero>
      </div>
      <span :class="cap">Copertina, nome, stato e Progress, centrati, a 16 di distanza</span>
    </div>
  </section>
</template>
