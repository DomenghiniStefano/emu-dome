<script setup lang="ts">
// Kit «Link» (project/components/Link/preview.html): in a sentence and on its own, per density.
import { Link, LinkPlacement } from '@/design-system/components/link'

const block = 'flex flex-col gap-4'
const head = 'm-0 text-subhead text-ink'
const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex flex-col items-start gap-2'
const cap = 'mt-1 font-mono text-caption text-ink-faint'
const { Standalone } = LinkPlacement
</script>

<template>
  <section :class="block">
    <h3 :class="head">Scrivania</h3>
    <div :class="row">
      <div :class="ex">
        <p class="m-0 max-w-sm text-body text-ink-muted">
          EmuDome cerca i giochi nelle cartelle che scegli.
          <Link href="#kit/link">Come aggiungere i tuoi giochi</Link>
        </p>
        <span :class="cap">Nel testo</span>
      </div>
      <div :class="ex">
        <span class="text-label"
          ><Link :placement="Standalone">Apri tutte le impostazioni</Link></span
        >
        <span :class="cap">Da solo, con la freccia</span>
      </div>
      <div :class="ex">
        <span class="text-label"><Link data-nav-focus>Mostra i backup</Link></span>
        <span :class="cap">Focus</span>
      </div>
      <div :class="ex">
        <span class="text-label"><Link disabled>Mostra i backup</Link></span>
        <span :class="cap">Disabilitato</span>
      </div>
    </div>
  </section>
  <section :class="block">
    <h3 :class="head">Telefono · data-density="touch"</h3>
    <div :class="row" data-density="touch">
      <div :class="ex">
        <span class="text-label-touch"
          ><Link :placement="Standalone">Apri tutte le impostazioni</Link></span
        >
        <span :class="cap">label-touch 16, area 48</span>
      </div>
    </div>
  </section>
  <section :class="block">
    <h3 :class="head">TV · data-layout="tv"</h3>
    <div :class="row" data-layout="tv">
      <div :class="ex">
        <span class="text-label-tv"
          ><Link :placement="Standalone" data-nav-focus>Apri tutte le impostazioni</Link></span
        >
        <span :class="cap">label-tv, col focus</span>
      </div>
    </div>
  </section>
</template>
