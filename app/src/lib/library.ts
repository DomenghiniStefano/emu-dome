// The game library as the interface sees it (boards L01–L03, L11, E01): one reactive copy of
// `emu.library.get`, kept up to date by `library://changed` (the rows that changed, or the whole
// library), plus the scan progress from `library://scan`. App.vue starts it once
// (`startLibrary`); the screens read `library`.
//
// The games list is replaced as a whole on every change and never changed in place, so it is kept
// out of Vue's deep reactivity (`markRaw`): assigning a new list is what the screens react to, and
// a library of thousands of games is not wrapped in proxies object by object on each change.
import { computed, markRaw, reactive } from 'vue'
import {
  emu,
  type ErrorCode,
  type GameFamily,
  type Library,
  type LibraryChanged,
  type LibraryFolder,
  type LibraryGame,
} from '@/emu'
import { errorText } from '@/i18n/labels'
import { familyIndex } from '@/lib/families'
import { latest } from '@/lib/latest'

/**
 * What the Library's E10 Banner «N file saltati» shows after a scan that skipped files of a folder
 * (or files) the user just picked (#127: an encrypted 3DS game, a file not recognised, #420: a cloud
 * provider's file not on this device yet). The games a scan added are said by a Snackbar, from
 * `lastScan`.
 */
export interface ScanSummary {
  /** Files with a game's extension the scan did not take, by reason. */
  skipped: { encrypted: number; unrecognised: number; unavailable: number }
}

const NONE_SKIPPED: ScanSummary['skipped'] = { encrypted: 0, unrecognised: 0, unavailable: 0 }

function skippedCount(s: ScanSummary['skipped']): number {
  return s.encrypted + s.unrecognised + s.unavailable
}

/**
 * A folder the user picked is being scanned: its skipped files are said once it ends. The scans
 * EmuDome starts by itself (at start, a folder changing) find the same files again each time and
 * say nothing about them.
 */
let picked = false

export const library = reactive({
  /** False until the first `get` answered (or failed). */
  loaded: false,
  /** Replaced whole, never changed in place (not deeply reactive). */
  games: markRaw([]) as LibraryGame[],
  folders: [] as LibraryFolder[],
  /** The regional versions grouped by Rust (#102), replaced whole like `games`. */
  families: markRaw([]) as GameFamily[],
  scanning: false,
  /** Latest `progress` of the running scan. */
  progress: null as { checked: number; found: number; folder: string | null } | null,
  summary: null as ScanSummary | null,
  /** How many scans have started (their `started`): a `done` that finds a newer one running
   * leaves `scanning` alone. */
  scans: 0,
  /** The latest scan that ended: its number (`scans` when it started) and the games it added,
   * its own count (`done`), never a difference of the list (#471 «Cerca di nuovo i giochi»). */
  lastScan: null as { run: number; added: number } | null,
  /** Text of the latest failure of `get`, already translated. */
  error: null as string | null,
})

/** The families indexed (lib/families.ts): rebuilt only when `library.families` is replaced. */
export const libraryFamilies = computed(() => familyIndex(library.families))

/**
 * What a library folder (`path`, as `library.folders` holds it) shows: the name Rust sends (the
 * path, or a picked Android folder's display name), else `unnamed` (a picked folder whose name
 * is not known, or a folder the library has not listed yet). Never the stored `content://` URI.
 */
export function folderLabel(folders: LibraryFolder[], path: string, unnamed: string): string {
  return folders.find(f => f.path === path)?.name ?? unnamed
}

/** How many games of the library come from the folder `path`. */
export const gamesIn = (games: readonly Pick<LibraryGame, 'folder'>[], path: string): number =>
  games.filter(g => g.folder === path).length

/**
 * A folder removed from row `removed`: the row whose X takes the focus among the `left` rows
 * drawn after it (the next one, now at the same place, else the previous one), or -1 when none
 * is left (the add button takes it).
 */
export function focusAfterRemoval(removed: number, left: number): number {
  return left === 0 ? -1 : Math.min(Math.max(removed, 0), left - 1)
}

/**
 * Why a game that is not available does not start, and the folder it concerns: a picked Android
 * folder Android no longer lets EmuDome read nor pick again (`blocked`: Download), one whose read
 * permission Android took back (`permissionLost`, #138: picking it again is enough), a folder that
 * cannot be reached (`unreachable`: moved or deleted), one on a disk or card that is not there
 * (`disconnected`), or the file itself gone (`missing`:
 * from a reachable folder, or a file added on its own).
 */
export type UnavailableReason =
  | {
      kind: 'blocked' | 'permissionLost' | 'unreachable' | 'disconnected'
      folder: LibraryFolder
    }
  | { kind: 'missing'; folder: null }

export function unavailableReason(
  game: Pick<LibraryGame, 'folder'>,
  folders: LibraryFolder[],
): UnavailableReason {
  const folder = folders.find(f => f.path === game.folder)
  switch (folder?.access) {
    case 'blocked':
    case 'permissionLost':
    case 'unreachable':
    case 'disconnected':
      return { kind: folder.access, folder }
    case 'reachable':
    case undefined:
      return { kind: 'missing', folder: null }
  }
}

/** The text of [unavailableReason]: `unnamed` as in `folderLabel`. */
export function unavailableError(
  game: Pick<LibraryGame, 'id' | 'folder'>,
  folders: LibraryFolder[],
  unnamed: string,
): ErrorCode {
  const reason = unavailableReason(game, folders)
  switch (reason.kind) {
    case 'blocked':
      return {
        code: 'libraryFolderBlocked',
        params: { path: folderLabel(folders, reason.folder.path, unnamed) },
      }
    case 'permissionLost':
      return {
        code: 'libraryFolderPermissionLost',
        params: { path: folderLabel(folders, reason.folder.path, unnamed) },
      }
    case 'unreachable':
      return {
        code: 'libraryFolderUnreachable',
        params: { path: folderLabel(folders, reason.folder.path, unnamed) },
      }
    case 'disconnected':
      return {
        code: 'libraryFolderDisconnected',
        params: { path: folderLabel(folders, reason.folder.path, unnamed) },
      }
    case 'missing':
      return { code: 'libraryGameUnavailable', params: { id: game.id } }
  }
}

// Rule 7: only the newest answer counts; a change event is newer than any `get` still on its way.
const reloads = latest()

/**
 * Whether a scan is running comes from the scan events (`started`, `done`) and from a plain `get`
 * (what the library is at that moment), never from a `library://changed` or from the `get` that
 * follows a `done` (`readScanning` off): those are built while the scan thread has not yet cleared
 * its flag, and are handled after `done`, so their `scanning: true` would stay for good (#420).
 */
function apply(l: Library, readScanning: boolean) {
  library.games = markRaw(l.games)
  library.families = markRaw(l.families)
  library.folders = l.folders
  if (readScanning) library.scanning = l.scanning
  library.error = null
  library.loaded = true
}

export async function reloadLibrary(readScanning = true) {
  const fresh = reloads.next()
  try {
    const l = await emu.library.get()
    if (!fresh()) return
    apply(l, readScanning)
  } catch (e) {
    if (!fresh()) return
    library.error = errorText(e)
    library.loaded = true
  }
}

/**
 * `library://changed`: the whole library replaces ours, the families replace ours, or each row
 * sent replaces the row with its id (a new list either way; ids the list does not show are left
 * out).
 */
export function applyLibraryChange(change: LibraryChanged) {
  // Any `get` still answering is older than this.
  reloads.next()
  if (change.kind === 'all') return apply(change.library, false)
  if (change.kind === 'families') {
    library.families = markRaw(change.families)
    return
  }
  const rows = new Map(change.games.map(g => [g.id, g]))
  library.games = markRaw(library.games.map(g => rows.get(g.id) ?? g))
}

async function scanDone(added: number, skippedNow: ScanSummary['skipped']) {
  const run = library.scans
  await reloadLibrary(false)
  if (run === library.scans) {
    library.scanning = false
    library.progress = null
  }
  library.lastScan = { run, added: Math.max(0, added) }
  const skipped = picked ? skippedNow : NONE_SKIPPED
  picked = false
  // Skipped files are counted again by every scan (each scan walks every folder): the newest
  // count is the one said; a scan that skipped nothing leaves the Banner shown as it is.
  if (skippedCount(skipped) > 0) library.summary = { skipped }
}

/**
 * Subscribes to the library events and loads it. Resolves one unlistener for both; if one
 * subscription fails, the other is stopped and the failure thrown.
 */
export async function startLibrary(): Promise<() => void> {
  const subscriptions = [
    emu.library.onChanged(applyLibraryChange),
    emu.library.onScan(e => {
      switch (e.phase) {
        case 'started':
          library.scans++
          library.scanning = true
          library.progress = null
          return
        case 'progress':
          library.scanning = true
          library.progress = { checked: e.checked, found: e.found, folder: e.folder }
          return
        case 'done':
          void scanDone(e.added, {
            encrypted: e.skippedEncrypted,
            unrecognised: e.skippedUnrecognised,
            unavailable: e.skippedUnavailable,
          })
      }
    }),
  ]
  const settled = await Promise.allSettled(subscriptions)
  const unlisten = settled.flatMap(r => (r.status === 'fulfilled' ? [r.value] : []))
  const stop = () => unlisten.forEach(off => off())
  const failed = settled.find(r => r.status === 'rejected')
  if (failed) {
    stop()
    throw failed.reason
  }
  await reloadLibrary()
  return stop
}

/** «Scegli una cartella…»: the backend adds the folder and scans it. Errors come back as text. */
export async function chooseFolder(): Promise<string | null> {
  // Set before: the scan of a small folder can end before the picker's answer arrives.
  picked = true
  try {
    if ((await emu.library.chooseFolder()) === null) picked = false
    return null
  } catch (e) {
    picked = false
    return errorText(e)
  }
}

/**
 * «Scegli dei file»: game files join the library one by one (the desktop's file dialog, Android's
 * document picker: where a folder is refused, Download, its files can still be picked), then a
 * scan; L11 says what it added and skipped. `filter` names the dialog's file type. Errors come
 * back as text.
 */
export async function addFiles(filter: string): Promise<string | null> {
  picked = true
  try {
    if ((await emu.library.addFiles(filter)) === null) picked = false
    return null
  } catch (e) {
    picked = false
    return errorText(e)
  }
}

/**
 * E01 «Scegli un'altra cartella»: a new folder replaces the unreachable one. `again` («Scegli di
 * nuovo la cartella», its permission taken back): the picker opens on the old folder (#141).
 */
export async function replaceFolder(old: string, again = false): Promise<string | null> {
  picked = true
  try {
    const chosen = await emu.library.chooseFolder(again ? old : undefined)
    if (chosen === null) picked = false
    if (chosen !== null && chosen !== old) await emu.library.removeFolder(old)
    return null
  } catch (e) {
    picked = false
    return errorText(e)
  }
}
