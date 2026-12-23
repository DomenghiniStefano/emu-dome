<script setup lang="ts">
// Kit «SideNav» (project/components/SideNav/preview.html): the settings' categories on the desktop
// (240 wide, with its header: the section's title and its search) and in TV (480 wide, groups 32
// apart). Each sample only at its own density; the phone has none (its categories are a page of
// rows). Picking a category moves the current one. Hover cannot be drawn at rest.
import { ref } from 'vue'
import { Search } from '@lucide/vue'
import { SideNav, type SideNavGroup } from '@/design-system/components/sidenav'
import { KitDensity, useKit } from '@/design-system/kit/kitState'

const kit = useKit()

const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex min-w-0 flex-col gap-2'
const cap = 'font-mono text-caption text-ink-faint'
const note = 'm-0 text-caption text-ink-muted'
// The header the slot takes: the section's title and a stand-in for the search field (the Input
// arrives with its own card).
const title = 'm-0 px-4 text-title text-ink'
const search =
  'flex min-h-control items-center gap-2 rounded-md bg-surface-high px-3 text-label text-ink-faint'

const groups: SideNavGroup[] = [
  { id: 'top', items: [{ id: 'featured', label: 'In primo piano' }] },
  {
    id: 'game',
    label: 'Gioco',
    items: [
      { id: 'video', label: 'Video', count: 1 },
      { id: 'fx', label: 'Effetti schermo' },
      { id: 'audio', label: 'Audio' },
      { id: 'speed', label: 'Velocità di gioco' },
    ],
  },
  {
    id: 'app',
    label: 'App',
    items: [
      { id: 'general', label: 'Generale' },
      { id: 'library', label: 'Libreria' },
    ],
  },
]
const desk = ref('video')
const withHead = ref('video')
const tv = ref('general')
</script>

<template>
  <h3 class="m-0 text-subhead text-ink">DS v2.1 · Scrivania e TV</h3>
  <p v-if="kit.density === KitDensity.Touch" :class="note">
    Sul telefono la colonna non c’è: le categorie sono una pagina di righe. Scegli scrivania o TV in
    alto.
  </p>
  <div v-if="kit.density === KitDensity.Desktop" :class="row">
    <div :class="ex">
      <div :style="{ width: '240px' }">
        <SideNav
          :groups="groups"
          :current="desk"
          label="Categorie delle impostazioni"
          @pick="id => (desk = id)"
        />
      </div>
      <span :class="cap">Scrivania · corrente: velo selected + barretta</span>
    </div>
    <div :class="ex">
      <div class="flex" :style="{ width: '240px', height: '360px' }">
        <SideNav
          :groups="groups"
          :current="withHead"
          label="Categorie delle impostazioni"
          @pick="id => (withHead = id)"
        >
          <h2 :class="title">Impostazioni</h2>
          <div :class="search" aria-hidden="true">
            <Search class="icon size-icon" />
            <span>Cerca</span>
          </div>
        </SideNav>
      </div>
      <span :class="cap">Con l’intestazione: titolo e ricerca a 12 dai gruppi, che scorrono</span>
    </div>
  </div>
  <div v-if="kit.density === KitDensity.Tv" :class="row">
    <div :class="ex">
      <div :style="{ width: '480px' }">
        <SideNav
          :groups="groups"
          :current="tv"
          label="Categorie delle impostazioni"
          @pick="id => (tv = id)"
        />
      </div>
      <span :class="cap">TV · gruppi a 32</span>
    </div>
  </div>
</template>
