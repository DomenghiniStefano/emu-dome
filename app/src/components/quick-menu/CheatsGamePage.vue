<script setup lang="ts">
// «Trucchi» in game (frames a06-1xx): the game's cheats as switches only, each on at once (the
// open game gets them, `emu.cheats.set`); the warning first, the way to add or change codes last
// (the game's details). The cheats in one list group (a06-101); none yet: the compact empty state
// with the small scene (a06-105). Its count of cheats on goes to «Trucchi»'s card
// (`count`).
import { computed, onMounted, ref, watch } from 'vue'
import { emu, type Cheat, type GameId } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { useErrorSink } from '@/composables/useToasts'
import { CheatItem, List } from '@/design-system/components/list'
import {
  EmptyState,
  EmptyStateShape,
  IlloScene,
  IlloSize,
} from '@/design-system/components/empty-state'
import { FieldNote } from '@/design-system/components/field'
import { Note } from '@/design-system/components/labelled-block'
import { cheatTitle, switched } from '@/components/details/cheatList'
import { useCheatSaves } from '@/components/details/useCheatSaves'
import { FocusMark } from './view'

const props = defineProps<{ gameId: GameId }>()
const emit = defineEmits<{ count: [number]; loaded: [] }>()
const { t } = useI18n()
const failWith = useErrorSink()

const list = ref<Cheat[] | null>(null)
const lines = (c: Cheat) => c.code.split('\n').filter(l => l.trim()).length
const first = { [FocusMark.SubInitial]: '' }

async function load() {
  const id = props.gameId
  try {
    const got = await emu.cheats.get(id)
    if (props.gameId !== id) return
    list.value = got.cheats
    emit('loaded')
  } catch (e) {
    if (props.gameId === id) failWith(e)
  }
}
/** Each switch shown at once and saved in order, so two quick presses keep both (useCheatSaves). */
const { save } = useCheatSaves({
  gameId: () => props.gameId,
  list,
  onError: failWith,
  reload: load,
})
// `save` reports its own failure: what it resolves is not needed here.
const turn = (index: number, on: boolean) =>
  list.value && void save(switched(list.value, index, on))
const onCount = computed(() => list.value?.filter(c => c.enabled).length ?? 0)
watch(onCount, n => emit('count', n))
onMounted(load)
</script>

<template>
  <template v-if="list && list.length">
    <Note warning>{{ t('qm.cheatsWarn') }}</Note>
    <List>
      <CheatItem
        v-for="(c, i) in list"
        :key="i"
        v-bind="i === 0 ? first : {}"
        :title="cheatTitle(c)"
        :sub="t('qm.cheatLines', { n: lines(c) }, lines(c))"
        :model-value="c.enabled"
        no-more
        @update:model-value="on => turn(i, on)"
      />
    </List>
    <FieldNote>{{ t('qm.cheatsWhere') }}</FieldNote>
  </template>
  <EmptyState
    v-else-if="list"
    :shape="EmptyStateShape.Compact"
    :illo="IlloScene.Cheats"
    :illo-size="IlloSize.Small"
    :title="t('qm.cheatsNone')"
    :text="t('qm.cheatsNoneText')"
  />
</template>
