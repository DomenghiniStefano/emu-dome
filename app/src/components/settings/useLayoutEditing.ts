// `screens.custom` (C09): the screens editor over the whole window, at the page's scope;
// `touch.tedit` (C06): the touch controls editor for the page's console. With no console the
// editor has layouts for (at «Tutti i giochi»), the console is chosen first (Trello #111,
// layoutEditors.ts). Closed, the focus goes back to the row's button.
import { nextTick, ref, type Ref } from 'vue'
import type { ConsoleId, SettingKey, SettingsScope } from '@/emu'
import {
  chosenTarget,
  directTarget,
  editorOf,
  type EditorTarget,
  type LayoutEditor,
} from './layoutEditors'

export function useLayoutEditing(scope: Ref<SettingsScope>, leaveOnClose: () => boolean) {
  const editing = ref<EditorTarget | null>(null)
  const choosing = ref<LayoutEditor | null>(null)
  let editOpener: HTMLElement | null = null
  function editScreens(key: SettingKey = 'screens.custom') {
    editOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const editor = editorOf(key)
    const target = directTarget(editor, scope.value)
    if (target) editing.value = target
    else choosing.value = editor
  }
  function chooseConsole(console: ConsoleId) {
    const editor = choosing.value
    choosing.value = null
    if (editor) editing.value = chosenTarget(editor, console)
  }
  function closeEditor() {
    editing.value = null
    choosing.value = null
    if (leaveOnClose()) return
    void nextTick(() => editOpener?.focus())
  }
  return { editing, choosing, editScreens, chooseConsole, closeEditor }
}
