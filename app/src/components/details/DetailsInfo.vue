<script setup lang="ts">
// Game details › «Informazioni» (#120): the game file (where, its size, play time, region,
// version, code, identity, engine: GameFileCard), the regional versions when it has some
// (DetailsVersions, #102 / #192), the game file on Google Drive (GameDriveFile, #190) and how
// it looks (GameLooksCard: the cover with «Cambia…», hidden from the library). Two columns on a
// computer, one on the phone.
//
// Controller / keyboard: the shell's nav scope; L12 opens its own.
import type { LibraryGame, SettingDevice } from '@/emu'
import DetailsVersions from './DetailsVersions.vue'
import GameDriveFile from './GameDriveFile.vue'
import GameFileCard from './GameFileCard.vue'
import GameLooksCard from './GameLooksCard.vue'

defineProps<{ game: LibraryGame; device?: SettingDevice | null }>()
const emit = defineEmits<{
  /** «Cambia…»: L12. */
  cover: []
  /** «Versioni» › «Gioca questa». */
  play: [LibraryGame]
  /** «Versioni» › «Mostra questa in libreria» done: the details of that version. */
  version: [LibraryGame]
  /** The Cloud section. */
  cloud: []
}>()
</script>

<template>
  <div class="flex flex-col gap-legacy-12">
    <div class="grid grid-cols-2 items-start gap-legacy-12 touch:grid-cols-1">
      <GameFileCard :game="game" :device="device" />
      <GameLooksCard :game="game" @cover="emit('cover')" />
    </div>
    <DetailsVersions :game="game" @play="g => emit('play', g)" @show="g => emit('version', g)" />
    <GameDriveFile :game="game" @cloud="emit('cloud')" />
  </div>
</template>
