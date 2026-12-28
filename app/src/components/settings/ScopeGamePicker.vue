<script setup lang="ts">
// The game picker of the ScopeBar's «Un gioco» (package SCHERMATE «T01», a11-205 on the phone's
// sheet, a11-207 in the list under the voice): a search field, which takes the focus, over the
// games given, each with its console. Picking one emits it; the bar closes itself.
import { computed, ref } from 'vue'
import type { LibraryGame } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { fold } from '@/lib/settingsModel'
import { Input, InputType } from '@/design-system/components/input'
import { List, ListItem } from '@/design-system/components/list'

const props = defineProps<{ games: readonly LibraryGame[] }>()
const emit = defineEmits<{ pick: [game: LibraryGame] }>()
const { t } = useI18n()

const query = ref('')
const shown = computed(() => {
  const q = fold(query.value.trim())
  return q ? props.games.filter(g => fold(g.title).includes(q)) : props.games
})
</script>

<template>
  <div class="flex flex-col gap-2">
    <Input
      v-model="query"
      :type="InputType.Search"
      :placeholder="t('settingsUi.scope.gameSearch')"
      :aria-label="t('settingsUi.scope.gameSearch')"
      data-nav-initial
    />
    <List v-if="shown.length">
      <ListItem
        v-for="g in shown"
        :key="g.id"
        :title="g.title"
        :sub="t(`console.${g.console}`)"
        @click="emit('pick', g)"
      />
    </List>
    <p v-else role="status" class="m-0 text-body text-ink-muted">
      {{ t('settingsUi.scope.gameNoMatch') }}
    </p>
  </div>
</template>
