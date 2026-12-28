<script setup lang="ts">
// «Trucchi» in game (frames a06-1xx): the game's cheats as switches only, each on at once (the
// open game gets them, `emu.cheats.set`); the warning first, the way to add or change codes last
// (the game's details). None yet: the empty state. Its count of cheats on goes to «Trucchi»'s card
// (`count`).
import { computed, onMounted, ref, watch } from 'vue'
import { emu, type Cheat, type GameId } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { useErrorSink } from '@/composables/useToasts'
import { CheatItem } from '@/design-system/components/list'
import { EmptyState, IlloScene } from '@/design-system/components/empty-state'
import { FieldNote } from '@/design-system/components/field'
import { Note } from '@/design-system/components/labelled-block'
import { cheatTitle, switched } from '@/components/details/cheatList'
import { FocusMark } from './view'

const props = defineProps<{ gameId: GameId }>()
const emit = defineEmits<{ count: [number] }>()
const { t } = useI18n()
const failWith = useErrorSink()

const list = ref<Cheat[] | null>(null)
const lines = (c: Cheat) => c.code.split('\n').filter(l => l.trim()).length
const first = { [FocusMark.SubInitial]: '' }

async function load() {
  const id = props.gameId
  try {
    const got = await emu.cheats.get(id)
    if (props.gameId === id) list.value = got.cheats
  } catch (e) {
    if (props.gameId === id) failWith(e)
  }
}
async function turn(index: number, on: boolean) {
  const id = props.gameId
  const now = list.value
  if (!now) return
  try {
    const saved = await emu.cheats.set(id, switched(now, index, on))
    if (props.gameId === id) list.value = saved
  } catch (e) {
    if (props.gameId === id) failWith(e)
  }
}
const onCount = computed(() => list.value?.filter(c => c.enabled).length ?? 0)
watch(onCount, n => emit('count', n))
onMounted(load)
</script>

<template>
  <template v-if="list && list.length">
    <Note warning>{{ t('qm.cheatsWarn') }}</Note>
    <div class="flex flex-col gap-2">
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
    </div>
    <FieldNote>{{ t('qm.cheatsWhere') }}</FieldNote>
  </template>
  <EmptyState
    v-else-if="list"
    :illo="IlloScene.Cheats"
    :title="t('qm.cheatsNone')"
    :text="t('qm.cheatsNoneText')"
  />
</template>
