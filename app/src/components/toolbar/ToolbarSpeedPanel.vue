<script setup lang="ts">
// «Velocità» on the toolbar (#245), the body of its Popover: the quick menu's speed choice
// (MenuSpeed: Normale, Veloce, Lento with the factors their settings give). «Imposta le velocità»
// is the Popover's foot.
import { computed, onMounted, ref } from 'vue'
import { emu, type SettingValue, type Speed } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import MenuSpeed from '@/components/quick-menu/MenuSpeed.vue'
import { modeSpeeds, speedChoices } from '@/components/quick-menu/speedChoices'

defineProps<{ speed: Speed }>()
const emit = defineEmits<{ speed: [Speed] }>()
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
  <MenuSpeed
    :choices="choices"
    :speed="speed"
    :ff-option="ff"
    :slow-option="slow"
    @speed="s => emit('speed', s)"
  />
</template>
