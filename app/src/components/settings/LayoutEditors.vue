<script setup lang="ts">
// The layout editor a settings row opened (useLayoutEditing), or the console's choice first.
import ScreenEditor from '@/components/screen-editor/ScreenEditor.vue'
import TouchEditor from '@/components/touch/TouchEditor.vue'
import type { ConsoleId } from '@/emu'
import LayoutConsoleChooser from './LayoutConsoleChooser.vue'
import type { EditorTarget, LayoutEditor } from './layoutEditors'

defineProps<{ editing: EditorTarget | null; choosing: LayoutEditor | null }>()
const emit = defineEmits<{ choose: [ConsoleId]; close: [] }>()
</script>

<template>
  <TouchEditor
    v-if="editing?.editor === 'touch'"
    :console="editing.console"
    :live="false"
    @close="emit('close')"
  />
  <ScreenEditor
    v-else-if="editing"
    :console="editing.console"
    :scope="editing.scope"
    :status="null"
    @close="emit('close')"
  />
  <LayoutConsoleChooser
    v-if="choosing"
    :editor="choosing"
    @choose="c => emit('choose', c)"
    @cancel="emit('close')"
  />
</template>
