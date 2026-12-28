<script setup lang="ts">
// The Library's page states (Kit «PageStates», «Banner», package SCHERMATE.md 02 «L11»), a stack of
// Banners over the games (BannerStack: at most two, the most serious on top):
// - a games search running while the library has games (neutral, its indeterminate Progress and the
//   games found so far); in an empty library the scene LibraryScan takes its place;
// - the files the last searches skipped (E10, a02-020 / 021; every search since it was closed,
//   lib/library.ts `mergeSummary`): «N file saltati», then each reason (an encrypted 3DS game, a
//   file not recognised, a cloud file not on this device yet, #420) with what to do; closable
//   (`close`). The games a search added are a Snackbar (useScanSnackbar), not a Banner;
// - each folder that cannot be reached (E01: gone or disconnected, its read permission taken back,
//   or a folder Android no longer lets EmuDome read, `blocked`), its games staying listed: «Gestisci
//   cartelle» (#471: the page where it is chosen again or unlinked), and for `blocked` «Scegli i file»; a
//   folder that may be on a drive (`unreachable`) adds «Ricollega il disco…» (#138), on the phone
//   «Rimetti la scheda SD e riapri EmuDome.» (a picked folder's state changes at a scan, at start).
//   Closable (DS.md «Banner»: a warning that does not block): closed for the run (closedBanners.ts).
// A Banner closed with the focus on its ×: the focus goes to the next Banner's first control, else
// to the page's first focus. A folder's name follows streamer mode.
import { computed, nextTick, useTemplateRef } from 'vue'
import { FolderCog } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import {
  Banner,
  BannerLayout,
  BannerStack,
  BannerTone,
  type BannerStackItem,
} from '@/design-system/components/banner'
import { Button, ButtonSize } from '@/design-system/components/button'
import { PageStates } from '@/design-system/components/page-states'
import { Progress } from '@/design-system/components/progress'
import { useAddGames } from '@/composables/useAddGames'
import { useShellJump } from '@/components/shell/useShellJump'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { library } from '@/lib/library'
import { focusInitial } from '@/nav'
import { closedFolders } from './closedBanners'
import type { UnreachableFolder } from './libraryView'

const props = defineProps<{
  folders: UnreachableFolder[]
  /** The phone: the folder's banner in its block form, the wording of a phone's card. */
  phone: boolean
}>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()
const { busy, addFiles } = useAddGames()
const jump = useShellJump()

type Item = BannerStackItem &
  ({ kind: 'scan' } | { kind: 'skipped' } | { kind: 'folder'; folder: UnreachableFolder })

const skipped = computed(() => {
  const s = library.summary
  if (!s) return null
  const { encrypted, unrecognised, unavailable } = s.skipped
  const n = encrypted + unrecognised + unavailable
  if (n === 0) return null
  return {
    title: t('library.added.skipped', { n }, n),
    lines: [
      encrypted > 0 ? t('library.added.encrypted', { n: encrypted }, encrypted) : '',
      unrecognised > 0 ? t('library.added.unrecognised', { n: unrecognised }, unrecognised) : '',
      unavailable > 0 ? t('library.added.unavailable', { n: unavailable }, unavailable) : '',
    ].filter(line => line !== ''),
  }
})

const items = computed<Item[]>(() => [
  ...(library.scanning && library.games.length > 0
    ? [{ key: 'scan', kind: 'scan', tone: BannerTone.Neutral, at: 2 } as const]
    : []),
  ...(skipped.value
    ? [{ key: 'skipped', kind: 'skipped', tone: BannerTone.Warning, at: 1 } as const]
    : []),
  ...props.folders
    .filter(folder => !closedFolders.has(folder.path))
    .map((folder): Item => ({
      key: folder.path,
      kind: 'folder',
      folder,
      tone: BannerTone.Warning,
      at: 0,
    })),
])

const found = computed(() => library.progress?.found ?? 0)
const folderName = (f: UnreachableFolder) => streamer.folder(f.name ?? t('library.folderUnnamed'))
function folderText(f: UnreachableFolder) {
  const path = folderName(f)
  if (f.access === 'blocked') return t('library.blocked.text', { path })
  if (f.access === 'permissionLost') return t('library.permissionLost.text', { path })
  const key = props.phone ? 'library.unreachable.textPhone' : 'library.unreachable.text'
  return t(key, { path, count: f.count }, f.count)
}

const root = useTemplateRef<{ $el: HTMLElement }>('root')
/** Closes a Banner; with the focus on its ×, hands the focus on (read before it goes). */
async function close(item: Item) {
  const el = root.value?.$el
  const page = el?.parentElement
  const had = !!el?.contains(document.activeElement)
  if (item.kind === 'folder') closedFolders.add(item.folder.path)
  else emit('close')
  if (!had) return
  await nextTick()
  const next = root.value?.$el.querySelector<HTMLElement>('button')
  if (next) next.focus()
  else if (page) focusInitial(page)
}
</script>

<template>
  <PageStates v-if="items.length" ref="root">
    <BannerStack :items="items">
      <template #default="{ item }">
        <Banner
          v-if="item.kind === 'scan'"
          :title="t('library.scan.title')"
          :layout="BannerLayout.Status"
        >
          <template #meter>
            <Progress
              :label="t('library.scan.title')"
              :detail="t('library.scan.found', { found }, found)"
            />
          </template>
        </Banner>
        <Banner
          v-else-if="item.kind === 'skipped' && skipped"
          :title="skipped.title"
          :tone="item.tone"
          closable
          @close="close(item)"
        >
          <template v-for="(line, i) in skipped.lines" :key="i"
            ><br v-if="i > 0" />{{ line }}</template
          >
        </Banner>
        <Banner
          v-else-if="item.kind === 'folder'"
          :title="t('library.unreachable.title')"
          :tone="BannerTone.Warning"
          :layout="phone ? BannerLayout.Block : BannerLayout.Inline"
          closable
          @close="close(item)"
        >
          {{ folderText(item.folder)
          }}<template v-if="item.folder.access === 'unreachable'"
            ><br />{{
              t(phone ? 'library.unreachable.hintPhone' : 'library.unreachable.hint')
            }}</template
          >
          <template #actions>
            <Button
              v-if="item.folder.access === 'blocked'"
              :size="ButtonSize.Small"
              :busy="busy?.kind === 'files'"
              @click="addFiles"
              >{{ t('library.blocked.files') }}</Button
            >
            <Button
              :size="ButtonSize.Small"
              :icon="FolderCog"
              :disabled="!jump"
              @click="jump?.('manageFolders')"
              >{{ t('library.folders.manage') }}</Button
            >
          </template>
        </Banner>
      </template>
    </BannerStack>
  </PageStates>
</template>
