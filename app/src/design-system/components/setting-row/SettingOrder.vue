<script setup lang="ts">
// An ordered choice (Kit SettingRow «Scelta multipla ordinata», `ed-order`): a list chosen and
// ordered («Disposizioni da alternare»), the control of a row laid `Under`. The chosen items in a
// row with their number, no ground (they are not pressed one by one), then «Modifica l'elenco»,
// which opens a Dialog (the phone's sheet, the TV panel) with every item as a Checkbox in the order
// they take turns: the chosen ones first, then the others. Each item's «…» Menu moves it («Sposta
// su», «Sposta giù»): the same with mouse, touch and controller, no dragging. Every change applies
// at once (`v-model`: the chosen values, in order).
import { computed, nextTick, ref, watch } from 'vue'
import { Ellipsis, Pencil } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Checkbox } from '@/design-system/components/checkbox'
import { Dialog } from '@/design-system/components/dialog'
import { List, ListItem } from '@/design-system/components/list'
import { Menu, MenuItem } from '@/design-system/components/menu'
import { useDsTexts } from '@/design-system/lib/texts'
import { fullOrder, moveItem } from './settingRow'
import { ORDER, ORDER_CHOICE, ORDER_ITEM, ORDER_NUM } from './variants'

const props = defineProps<{
  /** Every item that can be chosen. */
  options: readonly { value: string; label: string }[]
  /** The setting's name: the Dialog's title. */
  title: string
  /** The row's title id (SettingRow's slot), naming the list. */
  labelledby?: string
  disabled?: boolean
}>()
const model = defineModel<string[]>({ required: true })
/** `dialog`: its Dialog opened or closed (TV shows that Dialog's keys). */
const emit = defineEmits<{ dialog: [open: boolean] }>()
const texts = useDsTexts()

const labelOf = (value: string) => props.options.find(o => o.value === value)?.label ?? value
const chosen = computed(() => model.value.filter(v => props.options.some(o => o.value === v)))

const open = ref(false)
watch(open, now => emit('dialog', now))
// The Dialog's order, kept while it is open (an item unticked keeps its place).
const order = ref<string[]>([])
function edit() {
  order.value = fullOrder(
    props.options.map(o => o.value),
    model.value,
  )
  open.value = true
}
function tick(value: string, on: boolean) {
  const picked = on ? [...model.value, value] : model.value.filter(v => v !== value)
  model.value = order.value.filter(v => picked.includes(v))
}

// A move keeps the focus on the moved item's «…», wherever it went.
const body = ref<HTMLElement | null>(null)
async function move(value: string, dir: -1 | 1) {
  order.value = moveItem(order.value, value, dir)
  model.value = order.value.filter(v => model.value.includes(v))
  await nextTick()
  body.value
    ?.querySelector<HTMLElement>(`[data-order-value="${CSS.escape(value)}"] [aria-haspopup]`)
    ?.focus()
}
const menus = ref<Record<string, boolean>>({})
</script>

<template>
  <ol data-slot="ed-order" :aria-labelledby="labelledby" :class="ORDER">
    <li v-for="(value, i) in chosen" :key="value" :class="ORDER_ITEM">
      <span :class="ORDER_NUM" aria-hidden="true">{{ i + 1 }}</span>{{ labelOf(value) }}
    </li>
  </ol>
  <Button
    :emphasis="ButtonEmphasis.Low"
    :size="ButtonSize.Small"
    :icon="Pencil"
    :disabled="disabled"
    @click="edit"
    >{{ texts.orderEdit }}</Button
  >
  <Dialog v-model:open="open" :title="title" :text="texts.orderHint">
    <div ref="body">
      <List>
        <ListItem v-for="(value, i) in order" :key="value" as="div" :data-order-value="value">
          <Checkbox
            :model-value="model.includes(value)"
            :class="ORDER_CHOICE"
            @update:model-value="(on: boolean) => tick(value, on)"
            >{{ labelOf(value) }}</Checkbox
          >
          <template #trail>
            <Menu
              v-model:open="menus[value]"
              :label="texts.orderMore.replace('{name}', labelOf(value))"
              :title="labelOf(value)"
            >
              <template #trigger>
                <Button
                  :emphasis="ButtonEmphasis.Low"
                  :size="ButtonSize.Small"
                  :icon="Ellipsis"
                  :label="texts.orderMore.replace('{name}', labelOf(value))"
                />
              </template>
              <MenuItem :disabled="i === 0" @select="move(value, -1)">{{ texts.orderUp }}</MenuItem>
              <MenuItem :disabled="i === order.length - 1" @select="move(value, 1)">{{
                texts.orderDown
              }}</MenuItem>
            </Menu>
          </template>
        </ListItem>
      </List>
    </div>
  </Dialog>
</template>
