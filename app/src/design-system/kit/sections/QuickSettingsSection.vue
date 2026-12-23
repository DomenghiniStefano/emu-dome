<script setup lang="ts">
// Kit «QuickSettings» (project/components/QuickSettings/preview.html), block by block: the tiles in
// the quick menu (a value inherited, one in trial at the list's end, one locked), the trial Banner
// (one change, three, the desktop's one-line bar), the phone, TV and TV's side panel. Fake data;
// each sample only at its own density. In TV ◀ ▶ step the focused tile's value.
import { Save, Undo2 } from '@lucide/vue'
import { reactive } from 'vue'
import { Banner, BannerLayout } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Link, LinkPlacement } from '@/design-system/components/link'
import { QuickMenu, QuickMenuForm, QuickMenuSection } from '@/design-system/components/quick-menu'
import { QuickSetting, QuickSettings } from '@/design-system/components/quick-settings'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 max-w-xl font-mono text-caption text-ink-faint'
const stage = 'relative overflow-hidden rounded-lg p-7'
const scrim = 'absolute inset-0 bg-scrim-game'
const over = 'relative'
const w = (px: number) => ({ width: `${px}px` })
const game = {
  background: 'linear-gradient(135deg, var(--cover-1), var(--cover-3) 55%, var(--cover-2))',
}
const tvFrame = 'relative overflow-hidden rounded-lg border border-outline-variant'
const tvScreen = {
  width: '1920px',
  height: '1080px',
  transform: 'scale(.6)',
  transformOrigin: '0 0',
}

const lists = {
  size: ['Adatta', 'Pixel interi', 'Riempi lo schermo'],
  smooth: ['Nitida', 'Morbida'],
}
const at = reactive({ size: 1, smooth: 1 })
const step = (key: keyof typeof lists, by: number) => {
  at[key] = Math.min(lists[key].length - 1, Math.max(0, at[key] + by))
}
const locked = 'Su questo sistema il metodo Accelerato non è disponibile.'
</script>

<template>
  <section :class="block">
    <h3 :class="head">
      {{
        is(KitDensity.Desktop)
          ? 'Scrivania · nel menu rapido, «Schermi e immagine»'
          : is(KitDensity.Touch)
            ? 'Telefono · data-density="touch"'
            : 'TV · data-layout="tv"'
      }}
    </h3>
    <div :class="ex">
      <div :class="stage" :style="is(KitDensity.Touch) ? [game, w(360)] : game">
        <div :class="scrim" />
        <div :class="over">
          <QuickMenu :style="is(KitDensity.Desktop) ? w(600) : {}">
            <QuickMenuSection title="Schermi e immagine">
              <QuickSettings>
                <QuickSetting
                  name="Dimensione dell’immagine"
                  :value="lists.size[at.size] ?? ''"
                  inherited="Tutti i giochi"
                  :first="at.size === 0"
                  :last="at.size === lists.size.length - 1"
                  @previous="step('size', -1)"
                  @next="step('size', 1)"
                />
                <QuickSetting
                  name="Smussatura dei pixel"
                  :value="lists.smooth[at.smooth] ?? ''"
                  origin="Solo questo gioco"
                  trial
                  :first="at.smooth === 0"
                  :last="at.smooth === lists.smooth.length - 1"
                  @previous="step('smooth', -1)"
                  @next="step('smooth', 1)"
                />
                <QuickSetting name="Effetto schermo" value="TV curva" :locked="locked" />
              </QuickSettings>
            </QuickMenuSection>
          </QuickMenu>
        </div>
      </div>
      <span :class="cap"
        >Tre tessere: il valore con ‹ › per scorrerlo; «In prova» (il segno di «Modificato») solo
        per questo gioco; bloccata: niente frecce, il valore in ink-muted, il perché pieno</span
      >
    </div>
  </section>

  <section :class="block">
    <h3 :class="head">Le modifiche in prova</h3>
    <div :class="row">
      <div :class="ex" :style="w(is(KitDensity.Touch) ? 360 : 560)">
        <Banner title="1 modifica in prova: Morbida">
          Le vedi già nel gioco. Se chiudi il gioco senza salvarle, tornano come prima.
          <template #actions>
            <Button :emphasis="ButtonEmphasis.Low" :size="ButtonSize.Small" :icon="Undo2"
              >Annulla le modifiche</Button
            >
            <Button :size="ButtonSize.Small" :icon="Save">Salva per questo gioco</Button>
          </template>
          <template #foot>
            <Link :placement="LinkPlacement.Standalone"
              >Salva invece per tutti i giochi Game Boy Advance</Link
            >
          </template>
        </Banner>
        <span :class="cap"
          >Una modifica: Banner neutro con le due risposte e, sotto, il Link per salvarle per tutta
          la console</span
        >
      </div>
      <div v-if="is(KitDensity.Desktop)" :class="ex" :style="w(560)">
        <Banner title="3 modifiche in prova: Riempi lo schermo, Morbida, TV curva">
          Le vedi già nel gioco. Se chiudi il gioco senza salvarle, tornano come prima.
          <template #actions>
            <Button :emphasis="ButtonEmphasis.Low" :size="ButtonSize.Small" :icon="Undo2"
              >Annulla le modifiche</Button
            >
            <Button :size="ButtonSize.Small" :icon="Save">Salva per questo gioco</Button>
          </template>
          <template #foot>
            <Link :placement="LinkPlacement.Standalone"
              >Salva invece per tutti i giochi Nintendo DS</Link
            >
          </template>
        </Banner>
        <span :class="cap">Tre modifiche, nomi lunghi</span>
      </div>
      <div v-if="!is(KitDensity.Touch)" :class="ex" :style="w(720)">
        <Banner title="1 modifica in prova: Morbida" :layout="BannerLayout.Inline">
          <template #actions>
            <Button :emphasis="ButtonEmphasis.Low" :size="ButtonSize.Small" :icon="Undo2"
              >Annulla le modifiche</Button
            >
            <Button :size="ButtonSize.Small" :icon="Save">Salva per questo gioco</Button>
          </template>
        </Banner>
        <span :class="cap">Barra: il titolo e le due risposte in una riga</span>
      </div>
    </div>
  </section>

  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania · pannello in basso (ed-qm--bottom)</h3>
    <div :class="ex">
      <QuickMenu :form="QuickMenuForm.Bottom">
        <QuickMenuSection title="Schermi e immagine">
          <QuickSettings>
            <QuickSetting
              name="Dimensione dell’immagine"
              value="Pixel interi"
              inherited="Tutti i giochi"
            />
            <QuickSetting
              name="Smussatura dei pixel"
              value="Morbida"
              origin="Solo questo gioco"
              trial
              last
            />
            <QuickSetting name="Effetto schermo" value="TV curva" :locked="locked" />
            <QuickSetting name="Disposizione" value="In colonna" inherited="Nintendo DS" />
          </QuickSettings>
        </QuickMenuSection>
      </QuickMenu>
      <span :class="cap">Quattro tessere per riga nel pannello da 1040</span>
    </div>
  </section>

  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · pannello laterale (ed-qm--side)</h3>
    <div :class="tvFrame" :style="{ width: '1152px', height: '648px' }">
      <div class="relative bg-letterbox" :style="tvScreen">
        <QuickMenu :form="QuickMenuForm.Side" title="Schermi e immagine">
          <QuickSettings>
            <QuickSetting
              name="Dimensione dell’immagine"
              value="Pixel interi"
              inherited="Tutti i giochi"
            />
            <QuickSetting
              name="Smussatura dei pixel"
              value="Morbida"
              origin="Solo questo gioco"
              trial
              last
            />
            <QuickSetting name="Effetto schermo" value="TV curva" :locked="locked" />
          </QuickSettings>
        </QuickMenu>
      </div>
    </div>
    <span :class="cap"
      >Pannello da 780 a tutta altezza sul lato destro: il gioco resta visibile</span
    >
  </section>
</template>
