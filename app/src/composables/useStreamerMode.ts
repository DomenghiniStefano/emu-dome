// Streamer mode (Trello #243): `general.streamer`, per device. App.vue calls `startStreamerMode`
// once: it reads the setting into `lib/streamerMode.ts` and follows its changes. A screen that
// shows a path, a folder or the Drive account takes its text, or `on`, from `useStreamerMode`, never
// from its own check; toasts over the game are held back by ToastStack (`visibleToasts`).
import { computed, onMounted } from 'vue'
import { useI18n } from '@/i18n/typed'
import { reportError } from '@/lib/errors'
import { readSetting } from '@/lib/settingsModel'
import { shownFolder, shownPath, streamerMode } from '@/lib/streamerMode'
import { onSettingsChanged } from './useSettingsChanged'
import { useListeners } from './useListeners'

async function read() {
  streamerMode.value = (await readSetting('general.streamer'))?.value === true
}

/** App.vue, once: the setting read at mount and again at every change. */
export function startStreamerMode() {
  const listeners = useListeners()
  onMounted(async () => {
    try {
      await listeners.add(
        onSettingsChanged('general.streamer', () => void read().catch(reportError)),
      )
      await read()
    } catch (e) {
      reportError(e)
    }
  })
}

/** What a screen shows of a path and a folder; one with the Drive account asks `on`. */
export function useStreamerMode() {
  const { t } = useI18n()
  return {
    on: computed(() => streamerMode.value),
    /** A file's path: its name only in streamer mode. */
    path: (path: string) => shownPath(path, streamerMode.value),
    /** A folder's name (or path): «Cartella scelta» in streamer mode. */
    folder: (name: string) => shownFolder(name, t('library.folderUnnamed'), streamerMode.value),
  }
}
