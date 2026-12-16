import type { InjectionKey } from 'vue'

/** The id of the ToolTiles' note, for its unavailable tiles' `aria-describedby`. */
export const TOOL_NOTE_ID: InjectionKey<() => string | undefined> = Symbol('tool-note-id')
