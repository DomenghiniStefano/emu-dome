<script setup lang="ts">
// Kit «Switch» (project/components/Switch/preview.html): on and off, focus, unavailable with its
// reason, per density.
// Each sample only at its own density, the one chosen at the top of the page.
import { reactive } from 'vue'
import { Switch } from '@/design-system/components/switch'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()
const is = (density: KitDensity) => kit.density === density

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const col = 'flex flex-col'
const cap = 'mt-1 font-mono text-caption text-ink-faint'

const on = reactive({ fps: true, rumble: false, transp: false, cloud: true, touch: false })
</script>

<template>
  <section v-if="is(KitDensity.Desktop)" :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="col">
          <Switch v-model="on.fps" hint="Un contatore in un angolo dello schermo"
            >Mostra i fotogrammi al secondo</Switch
          >
          <Switch v-model="on.rumble">Vibrazione del controller</Switch>
        </div>
        <span :class="cap">Acceso e spento</span>
      </div>
      <div :class="ex">
        <Switch v-model="on.transp" data-nav-focus>Riduci la trasparenza</Switch>
        <span :class="cap">Focus</span>
      </div>
      <div :class="ex">
        <Switch v-model="on.cloud" disabled hint="Collega un account per usarla"
          >Sincronizza nel cloud</Switch
        >
        <span :class="cap">Disabilitato</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Touch)" :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row">
      <div :class="ex">
        <div :class="col">
          <Switch v-model="on.fps">Vibrazione</Switch>
          <Switch v-model="on.touch">Mostra i controlli touch</Switch>
        </div>
        <span :class="cap">Interruttore 44 × 24, riga 48</span>
      </div>
    </div>
  </section>
  <section v-if="is(KitDensity.Tv)" :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row">
      <div :class="ex">
        <Switch v-model="on.fps" data-nav-focus>Mostra i fotogrammi al secondo</Switch>
        <span :class="cap">Interruttore 60 × 32, riga 64</span>
      </div>
    </div>
  </section>
</template>
