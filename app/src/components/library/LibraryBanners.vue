<script setup lang="ts">
// The Library's page states (Kit «PageStates», «Banner», r02 L11), a stack of Banners over the
// games (BannerStack: at most two, the most serious on top):
// - the scan running (neutral, its indeterminate Progress and the games found so far);
// - what the last scans added (L11 summary, #127: every scan since it was closed, lib/library.ts
//   `mergeSummary`): «N giochi aggiunti» with the count per console, or «N file saltati» when
//   nothing came in, then each reason files were skipped for (an encrypted 3DS game, a file not
//   recognised, a cloud file not on this device yet, #420) with what to do; a warning when
//   anything was skipped or nothing added; its «×» closes it (`close`);
// - each folder that cannot be reached (E01: gone or disconnected, its read permission taken back,
//   or a folder Android no longer lets EmuDome read, `blocked`), its games staying listed: «Scegli
//   un’altra cartella…» (or «Scegli di nuovo la cartella»), and for `blocked` «Scegli i file»; a
//   folder that may be on a drive (`unreachable`) adds «Ricollega il disco…» (#138), on the phone
//   «Rimetti la scheda SD e riapri EmuDome.» (a picked folder's state changes at a scan, at start).
// A folder's name follows streamer mode.
import { computed } from 'vue'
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
import { useStreamerMode } from '@/composables/useStreamerMode'
import { consoleCounts } from '@/lib/consoleCounts'
import { library } from '@/lib/library'
import type { UnreachableFolder } from './libraryView'

const props = defineProps<{
  folders: UnreachableFolder[]
  /** The phone: the folder's banner in its block form, the wording of a phone's card. */
  phone: boolean
}>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()
const { busy, addFiles, replaceFolder } = useAddGames()

type Item = BannerStackItem &
  ({ kind: 'scan' } | { kind: 'summary' } | { kind: 'folder'; folder: UnreachableFolder })

const summary = computed(() => {
  const s = library.summary
  if (!s) return null
  const { encrypted, unrecognised, unavailable } = s.skipped
  const skipped = encrypted + unrecognised + unavailable
  const counts = consoleCounts(s.perConsole, { hideEmpty: true })
  return {
    warning: s.added === 0 || skipped > 0,
    title:
      s.added === 0 && skipped > 0
        ? t('library.added.skipped', { n: skipped }, skipped)
        : t('library.added.title', { n: s.added }, s.added),
    lines: [
      counts.map(c => `${c.count} ${t(c.label)}`).join(' · '),
      encrypted > 0 ? t('library.added.encrypted', { n: encrypted }, encrypted) : '',
      unrecognised > 0 ? t('library.added.unrecognised', { n: unrecognised }, unrecognised) : '',
      unavailable > 0 ? t('library.added.unavailable', { n: unavailable }, unavailable) : '',
    ].filter(line => line !== ''),
  }
})

const items = computed<Item[]>(() => [
  ...(library.scanning
    ? [{ key: 'scan', kind: 'scan', tone: BannerTone.Neutral, at: 2 } as const]
    : []),
  ...(summary.value
    ? [
        {
          key: 'summary',
          kind: 'summary',
          tone: summary.value.warning ? BannerTone.Warning : BannerTone.Neutral,
          at: 1,
        } as const,
      ]
    : []),
  ...props.folders.map((folder): Item => ({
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
const replacing = (f: UnreachableFolder) =>
  busy.value?.kind === 'replace' && busy.value.path === f.path
</script>

<template>
  <PageStates v-if="items.length">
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
          v-else-if="item.kind === 'summary' && summary"
          :title="summary.title"
          :tone="item.tone"
          closable
          @close="emit('close')"
        >
          <template v-for="(line, i) in summary.lines" :key="i"
            ><br v-if="i > 0" />{{ line }}</template
          >
        </Banner>
        <Banner
          v-else-if="item.kind === 'folder'"
          :title="t('library.unreachable.title')"
          :tone="BannerTone.Warning"
          :layout="phone ? BannerLayout.Block : BannerLayout.Inline"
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
              :busy="replacing(item.folder)"
              @click="replaceFolder(item.folder.path, item.folder.access === 'permissionLost')"
              >{{
                t(
                  item.folder.access === 'permissionLost'
                    ? 'library.permissionLost.choose'
                    : 'library.unreachable.choose',
                )
              }}</Button
            >
          </template>
        </Banner>
      </template>
    </BannerStack>
  </PageStates>
</template>
