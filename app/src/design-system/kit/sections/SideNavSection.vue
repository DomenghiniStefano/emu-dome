<script setup lang="ts">
// Kit «SideNav» (project/components/SideNav/preview.html): the settings' categories on the desktop
// (240 wide) and in TV (480 wide, groups 32 apart). Picking a category moves the current one. Hover
// cannot be drawn at rest.
import { ref } from 'vue'
import { SideNav, type SideNavGroup } from '@/design-system/components/sidenav'

const row = 'flex flex-wrap items-start gap-x-8 gap-y-6'
const ex = 'flex min-w-0 flex-col gap-2'
const cap = 'font-mono text-caption text-ink-faint'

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
const tv = ref('general')
</script>

<template>
  <h3 class="m-0 text-subhead text-ink">DS v2.1 · Scrivania e TV</h3>
  <div :class="row">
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
    <div :class="ex" data-layout="tv">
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
