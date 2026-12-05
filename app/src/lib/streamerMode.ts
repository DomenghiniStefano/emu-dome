// Streamer mode (Trello #243, `general.streamer`): what the interface hides while the user is
// on air, so an audience reads no file path, folder name or Drive account, and no notice lands
// over the game. This module is the state and the pure rules; `composables/useStreamerMode.ts`
// reads the setting into it and hands the screens the helpers, so no screen decides on its own.
import { shallowRef } from 'vue'

/** Whether streamer mode is on (set from `general.streamer` by `startStreamerMode`). */
export const streamerMode = shallowRef(false)

/**
 * The last part of a path: the file's name, or the document's (a `content://` URI is decoded
 * first, so its `primary%3AROMs%2Fgame.gba` reads `game.gba`). A path ending in a separator gives
 * its last folder; an empty text gives an empty one.
 */
export function redactPath(path: string): string {
  let text = path.trim()
  try {
    text = decodeURIComponent(text)
  } catch {
    // Not percent-encoded text (a lone `%` in a file name): split it as it is.
  }
  const parts = text.split(/[\\/]/).filter(p => p !== '')
  return parts.at(-1) ?? ''
}

/** A path as the screens show it: whole, or only its file name in streamer mode. */
export const shownPath = (path: string, on: boolean = streamerMode.value) =>
  on ? redactPath(path) : path

/** A folder as the screens show it: its name, or `hidden` (a neutral word) in streamer mode. */
export const shownFolder = (name: string, hidden: string, on: boolean = streamerMode.value) =>
  on ? hidden : name

/** The error parameters that hold a place on the disk: a path or folder is hidden, a file keeps its name. */
export function redactErrorParams(
  params: Record<string, unknown>,
  hiddenFolder: string,
  on: boolean = streamerMode.value,
): Record<string, unknown> {
  if (!on) return params
  const out = { ...params }
  for (const key of ['path', 'folder'] as const) {
    if (typeof out[key] === 'string') out[key] = hiddenFolder
  }
  if (typeof out.file === 'string') out.file = redactPath(out.file)
  return out
}
