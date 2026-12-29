<script setup lang="ts">
// The assignment of one button (Kit «BindingRow»): on the left what happens (a console's button,
// an EmuDome shortcut), on the right the key that does it, in a CaptureField. Drawn only: the
// screen listens for the key and gives the states (lib/controls.ts, cards 20 and 22).
//
// - The key in the default slot (a Kbd in its shape, keys pressed together in a KbdRow); `where`
//   its position when the name is not enough («a destra»).
// - A press on the field (A, Enter, a click) emits `capture`; while `listening`, Esc emits `abort`
//   (with the controller Home cancels, in the screen's listener: B can be assigned too). The line
//   under the name says how: `controller` picks Home over Esc.
// - `modified`: «Modificato» after the name and «Ripristina» under it (`reset`).
// - `warning`: two rows on the same key, the field in conflict and the warning under the name.
// - `resolve`: the key just pressed is another row's. A Banner under the row says so and takes the
//   focus on «Sposta qui»; `move`, `swap`, `cancel`, and the focus goes back to the field.
// - `soon`: not there yet («Prossimamente», the row faded, the field unavailable); `dsOnly`: it
//   works on the two-screen consoles only («Solo DS e 3DS»); `ndsOnly`: on the Nintendo DS alone
//   («Solo DS», the microphone).
// - `fixed`: a keyboard-only key, read and never changed («F11 solo da tastiera»); not in TV.
// - Ridisegno 2 · 13: `desc`, a line under the name (`ed-setting__desc`, package a09-012: «Puoi
//   usare anche il pulsante Home.» under the quick menu's shortcut), describing the field.
import { computed, nextTick, ref, useId, watch } from 'vue'
import { Undo2 } from '@lucide/vue'
import { Badge } from '@/design-system/components/badge'
import { Banner, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { CaptureField } from '@/design-system/components/capture-field'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { Kbd } from '@/design-system/components/kbd'
import {
  SETTING_BADGE,
  SETTING_HEAD,
  SETTING_MARK,
  SETTING_ORIGIN,
  SETTING_RESET,
} from '@/design-system/components/setting'
import { settingDescVariants } from '@/design-system/components/setting-row/variants'
import { useDsTexts } from '@/design-system/lib/texts'
import {
  BINDING_ANNOUNCE,
  BINDING_CAPTURE,
  BINDING_CONTROL,
  BINDING_FIXED,
  BINDING_RESOLVE,
  BINDING_ROW,
  BINDING_TITLE,
  BINDING_WHERE,
  bindingTextVariants,
  bindingVariants,
} from './variants'

const props = defineProps<{
  title: string
  /** The key's position, after it in the field («a destra»). */
  where?: string
  listening?: boolean
  countdown?: number
  /** The user is on a controller: the listening is cancelled with a button held, not Esc. */
  controller?: boolean
  /** On a controller, the name of the button held to cancel (the menu's back): «B» by default. */
  cancelKey?: string
  modified?: boolean
  /** Another row uses the same key: «L lo usa anche Select.» */
  warning?: string
  /** The key just pressed is another row's: «L lo usa già L.», with the three choices. */
  resolve?: string
  soon?: boolean
  dsOnly?: boolean
  /** It works on the Nintendo DS alone («Solo DS»): the microphone's shortcut. */
  ndsOnly?: boolean
  /** A keyboard-only key: its name, read in place of the field. */
  fixed?: string
  /** A line under the name: what else does it («Puoi usare anche il pulsante Home.»). */
  desc?: string
  /** The page's first focus is this row's field (C02 in TV and on the desktop, a09-016). */
  initial?: boolean
}>()
const emit = defineEmits<{
  capture: []
  abort: []
  reset: []
  move: []
  swap: []
  cancel: []
}>()
const texts = useDsTexts()

const id = useId()
const ids = {
  title: `${id}-title`,
  field: `${id}-field`,
  mark: `${id}-mark`,
  badge: `${id}-badge`,
  desc: `${id}-desc`,
  warning: `${id}-warning`,
  origin: `${id}-origin`,
  resolve: `${id}-resolve`,
}
const badge = computed(() =>
  props.soon
    ? texts.value.bindSoon
    : props.ndsOnly
      ? texts.value.bindNdsOnly
      : props.dsOnly
        ? texts.value.bindDsOnly
        : undefined,
)
const cancelHint = computed(() =>
  props.controller
    ? texts.value.captureCancelController.replace('{key}', props.cancelKey ?? 'B')
    : texts.value.captureCancelKeyboard,
)
const showReset = computed(() => props.modified && !props.listening)
const origin = computed(() => props.listening || showReset.value)
const describedby = computed(
  () =>
    [
      props.modified && ids.mark,
      badge.value && ids.badge,
      props.desc && ids.desc,
      props.warning && ids.warning,
      origin.value && ids.origin,
    ]
      .filter(Boolean)
      .join(' ') || undefined,
)

const resolveEl = ref<HTMLElement | null>(null)
const field = ref<{ $el: HTMLElement } | null>(null)

// X in TV (nav.ts's `contextmenu`) puts the default key back, as on a SettingRow.
function more(e: MouseEvent) {
  if (document.documentElement.dataset.layout !== 'tv' || !showReset.value || e.button === 2) return
  e.preventDefault()
  emit('reset')
}

function start() {
  if (!props.soon) emit('capture')
}

// The Banner takes the focus on its first choice when it opens, never at the mount (a row drawn
// with its Banner open does not steal the page's focus); a choice gives it back to the field,
// since the Banner goes away.
watch(
  () => props.resolve,
  async (now, before) => {
    if (!now || before) return
    await nextTick()
    resolveEl.value?.querySelector<HTMLElement>('button')?.focus()
  },
)
async function choose(choice: 'move' | 'swap' | 'cancel') {
  if (choice === 'move') emit('move')
  else if (choice === 'swap') emit('swap')
  else emit('cancel')
  await nextTick()
  field.value?.$el.focus()
}
</script>

<template>
  <div
    data-slot="ed-bind"
    :data-soon="soon ? 'true' : undefined"
    :class="bindingVariants({ fixed: fixed !== undefined })"
    @contextmenu="more"
  >
    <div data-slot="ed-setting" :class="BINDING_ROW">
      <div
        data-slot="ed-setting__text"
        :class="bindingTextVariants({ top: origin || warning !== undefined })"
      >
        <div data-slot="ed-setting__head" :class="SETTING_HEAD">
          <span :id="ids.title" data-slot="ed-setting__title" :class="BINDING_TITLE">{{
            title
          }}</span>
          <span v-if="modified" :id="ids.mark" data-slot="ed-setting__mark" :class="SETTING_MARK">{{
            texts.settingModified
          }}</span>
          <Badge v-if="badge" :id="ids.badge" :class="SETTING_BADGE">{{ badge }}</Badge>
        </div>
        <p
          v-if="desc"
          :id="ids.desc"
          data-slot="ed-setting__desc"
          :class="settingDescVariants({ soon })"
        >
          {{ desc }}
        </p>
        <FieldNote v-if="warning" :id="ids.warning" :tone="NoteTone.Warning">{{
          warning
        }}</FieldNote>
        <div v-if="origin" :id="ids.origin" data-slot="ed-setting__origin" :class="SETTING_ORIGIN">
          <template v-if="listening">{{ cancelHint }}</template>
          <Button
            v-else
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            :icon="Undo2"
            :class="SETTING_RESET"
            :aria-label="texts.settingResetName.replace('{name}', title)"
            @click="emit('reset')"
            >{{ texts.settingReset }}</Button
          >
        </div>
      </div>
      <div data-slot="ed-setting__control" :class="BINDING_CONTROL">
        <span v-if="fixed !== undefined" data-slot="ed-bind-fixed" :class="BINDING_FIXED"
          ><Kbd>{{ fixed }}</Kbd
          ><span>{{ texts.bindKeyboardOnly }}</span></span
        >
        <CaptureField
          v-else
          :id="ids.field"
          ref="field"
          :data-nav-initial="initial ? '' : undefined"
          :class="BINDING_CAPTURE"
          :labelledby="`${ids.title} ${ids.field}`"
          :aria-describedby="describedby"
          :aria-disabled="soon ? 'true' : undefined"
          :listening="listening"
          :controller="controller"
          :countdown="countdown"
          :conflict="warning !== undefined || resolve !== undefined"
          @start="start"
          @cancel="emit('abort')"
        >
          <slot />
          <span v-if="where" data-slot="ed-capture__hint" :class="BINDING_WHERE">{{ where }}</span>
        </CaptureField>
      </div>
      <span :class="BINDING_ANNOUNCE" aria-live="polite">{{
        listening ? texts.bindListening : ''
      }}</span>
    </div>
    <div v-if="resolve" ref="resolveEl" data-slot="ed-bind-resolve" :class="BINDING_RESOLVE">
      <Banner :tone="BannerTone.Warning" role="none">
        <span :id="ids.resolve">{{ resolve }}</span>
        <template #actions>
          <Button
            :size="ButtonSize.Small"
            :aria-describedby="ids.resolve"
            @click="choose('move')"
            >{{ texts.bindMove }}</Button
          >
          <Button :size="ButtonSize.Small" @click="choose('swap')">{{ texts.bindSwap }}</Button>
          <Button
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            @click="choose('cancel')"
            >{{ texts.bindCancel }}</Button
          >
        </template>
      </Banner>
    </div>
  </div>
</template>
