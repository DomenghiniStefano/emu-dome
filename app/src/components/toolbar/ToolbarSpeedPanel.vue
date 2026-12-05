<script setup lang="ts">
// «Velocità» on the toolbar (#245): the quick menu's speed picker (SpeedPicker: Normale, Avanti
// veloce, Rallentatore with the factors their settings give), over the game, in a popover.
// «Imposta le velocità» opens the quick menu.
import { computed, onMounted, ref } from 'vue'
import { emu, type SettingValue, type Speed } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { modeSpeeds, speedChoices } from '@/components/quick-menu/speedChoices'
import SpeedPicker from '@/components/quick-menu/SpeedPicker.vue'

defineProps<{ speed: Speed }>()
const emit = defineEmits<{ speed: [Speed]; more: [] }>()
const failWith = useErrorSink()

const ff = ref<SettingValue | null>(null)
const slow = ref<SettingValue | null>(null)
const choices = computed(() => {
  const m = modeSpeeds(ff.value, slow.value)
  return speedChoices(m.ff, m.slow)
})
onMounted(async () => {
  try {
    const rows = await emu.settings.page('speed', { level: 'session' })
    const of = (key: string) => rows.find(r => r.key === key)?.value ?? null
    ff.value = of('speed.ffval')
    slow.value = of('speed.slow')
  } catch (e) {
    failWith(e)
  }
})
</script>

<template>
  <SpeedPicker
    :choices="choices"
    :speed="speed"
    :ff-option="ff"
    :slow-option="slow"
    @speed="s => emit('speed', s)"
    @set-speeds="emit('more')"
  />
</template>
