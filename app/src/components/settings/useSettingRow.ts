// The words and options of one setting row (SettingRow): its name, its description (the live
// data some rows show in a neutral form), why it is locked at this level, its button's text and the
// options this device offers. The state itself is settingRowModel.ts's.
import { computed, onBeforeUnmount, onMounted, ref, watch, type ComputedRef } from 'vue'
import { backendKey, useI18n, type MessageKey } from '@/i18n/typed'
import {
  backgroundThumbUrl,
  emu,
  type ConsoleId,
  type SettingEntry,
  type SettingKey,
  type SettingLevel,
  type SettingRow,
  type SettingsSchema,
} from '@/emu'
import { LOCALE } from '@/i18n'
import { errorText, saveWhenLabel, sizeLabel } from '@/i18n/labels'
import { spaceBar } from '@/components/cloud/cloud'
import { cloud } from '@/components/cloud/cloudState'
import { useUpdates } from '@/composables/useUpdates'
import { biosStatus, refreshBiosStatus } from '@/lib/biosStatus'
import { ignore, report } from '@/lib/errors'
import { descWithKeys, FILE_PICKERS, KEY_INPUTS, msg, optionNotYet } from '@/lib/settingsModel'
import { useKeysShown } from '@/composables/useKeysShown'
import { UPDATE_ROWS, updateLine } from '@/lib/updates'
import {
  chosenFileName,
  hasRuntimeOptions,
  offeredOptions,
  optionUnavailable,
  rowState,
  rowValue,
  runtimeOptions,
  type RowState,
} from './settingRowModel'

/** How often a shown row with run-time options (`audio.out`) asks for them again. */
export const RUNTIME_OPTIONS_POLL_MS = 3000

/** One option of a choice, as the controls show it. */
export interface RowOption {
  id: string
  text: string
  desc: string
  /** Shown, not pickable yet (X05). */
  notYet: boolean
  /** Offered, but not for this console's games: the reason, and the option is not pickable. */
  why?: string
}

/** The engines rows and the `cores.lock` id of the core each one is about. */
const CORE_ROWS: Partial<Record<string, string>> = {
  'about.emgba': 'mgba',
  'about.emds': 'melondsds',
  'about.emaz': 'azahar',
}

export interface SettingRowInput {
  entry: SettingEntry
  row: SettingRow | undefined
  /** `video.surround` only: the page's `video.surroundImg` row, whose image the «Immagine tua»
   * tile shows as a thumbnail. */
  imageRow?: SettingRow | undefined
  schema: SettingsSchema
  level: SettingLevel
  scoped: boolean
  /** The console of the scope being edited: a row its emulator cannot honour is locked. */
  console?: ConsoleId | null
  /** Held by something outside the settings (the quick menu: `video.scale` while the touch layout
   * places the screens): locked with this reason whatever the level. */
  held?: MessageKey | null
}

export function useSettingRow(props: SettingRowInput) {
  const { t, te } = useI18n()
  const key = computed(() => props.entry.key)
  const value = computed(() => rowValue(props.entry, props.row))
  const state: ComputedRef<RowState> = computed(() => {
    const s = rowState(
      props.entry,
      props.row,
      props.schema,
      props.level,
      props.scoped,
      props.console ?? null,
    )
    return props.held ? { ...s, reason: props.held, disabled: true } : s
  })

  // A `bios.*` row with a picker: its status follows its value (the row reset, another file).
  // Unknown (no backend, as in tests): the row keeps saying «built-in».
  if (key.value.startsWith('bios.') && FILE_PICKERS[key.value])
    watch(value, () => void refreshBiosStatus().catch(() => {}), { immediate: true })

  // The rows about EmuDome's own update follow its status (`general.updates` locked in a build
  // that cannot update itself, `about.upd`'s line).
  const updates = UPDATE_ROWS.includes(props.entry.key) ? useUpdates() : null

  const version = ref('')
  onMounted(async () => {
    if (key.value === 'about.ver') version.value = await emu.appVersion()
  })

  /** `about.em*`: the version of the core this build ships (`cores.lock`, through the licences
   * rows), '' when it ships none (a desktop build has no 3DS core). */
  const coreVersion = ref('')
  onMounted(() => {
    const id = CORE_ROWS[key.value]
    if (!id) return
    report(
      emu.about.licences().then(rows => {
        coreVersion.value = rows.find(r => r.kind === 'core' && r.id === id)?.version ?? ''
      }),
    )
  })

  /** The options this device adds at run time (`audio.out`: the outputs it lists now), asked
   * again every RUNTIME_OPTIONS_POLL_MS while the row is shown: the audio library (cpal) tells
   * nothing when a device is plugged in or out. */
  const found = ref<string[]>([])
  let poll: ReturnType<typeof setInterval> | undefined
  let asking = false
  let failed = false
  const ask = () => {
    if (asking) return
    asking = true
    const asked = key.value
    const answer = emu.settings
      .runtimeOptions(asked)
      .then(list => {
        if (key.value === asked && list.join('\n') !== found.value.join('\n')) found.value = list
      })
      .finally(() => (asking = false))
    // A poll that keeps failing would toast every few seconds: the first failure is shown, the
    // repeats only logged.
    if (failed) ignore(answer, 'run-time options: failed again, already reported')
    else
      report(
        answer.catch((e: unknown) => {
          failed = true
          throw e
        }),
      )
  }
  onMounted(() => {
    if (!hasRuntimeOptions(props.entry)) return
    ask()
    poll = setInterval(ask, RUNTIME_OPTIONS_POLL_MS)
  })
  onBeforeUnmount(() => clearInterval(poll))

  /** `video.api`: the API the GPU runs on, so «Automatica» reads «Automatica (Vulkan)»; null
   * before the GPU is in use. */
  const apiInUse = ref<string | null>(null)
  onMounted(() => {
    if (key.value !== 'video.api') return
    report(
      emu.graphicsApi().then(api => {
        if (key.value === 'video.api') apiInUse.value = api
      }),
    )
  })
  const optionText = (id: string) => {
    const api = apiInUse.value
    if (key.value === 'video.api' && id === 'auto' && api && te(msg.option(key.value, api)))
      return t('settings.video.api.value.autoWith', { api: t(msg.option(key.value, api)) })
    // `{language}`: «Come il sistema (Italiano)» of `general.lang`; other options ignore it.
    return t(msg.option(key.value, id), {
      language: t(`settings.general.lang.option.${LOCALE}`),
    })
  }

  const name = computed(() => t(msg.name(key.value)))
  // A description that names keys (#148: `speed.rew`, `video.fps`…): the parts of the inputs
  // there only, so a touch-only phone reads no key. Followed only by the rows that have them.
  const keysShown = KEY_INPUTS.some(i => te(msg.keys(props.entry.key, i))) ? useKeysShown() : null
  const plainDesc = (k: SettingKey) =>
    keysShown
      ? descWithKeys(
          k,
          t(msg.desc(k)),
          keysShown.value,
          m => te(m),
          m => t(m),
        )
      : t(msg.desc(k))

  /** `cloud.acct`: signed in (as whom is the Cloud section's to say), signed out, or why this
   * build / system cannot sign in. */
  function cloudAccountText(): string {
    const s = cloud.status
    if (s && !s.configured) return errorText({ code: 'cloudNotConfigured' })
    if (s && !s.supported) return errorText({ code: 'cloudSignInUnsupported' })
    if (!s?.signedIn) return t('settings.cloud.acct.value.signedOut')
    return t('settings.cloud.acct.desc')
  }
  /** `cloud.space`: what is free, as last measured. */
  function cloudSpaceText(): string {
    const s = cloud.status
    if (!s?.signedIn) return t('settings.cloud.acct.value.signedOut')
    const bar = spaceBar(s)
    if (!bar) return t('cloud.space.unknown')
    if (bar.free === null || bar.limit === null) return t('cloud.space.unlimited')
    return t('settings.cloud.space.desc', {
      free: sizeLabel(bar.free),
      total: sizeLabel(bar.limit),
    })
  }

  // Rows whose description shows live data the app does not have yet get their neutral form.
  const baseDesc = computed(() => {
    const k = key.value
    const status = backendKey(`settings.${k}.status.${biosStatus(k)}`)
    if (k.startsWith('bios.') && te(status)) return t(status)
    // A number from Rust (`count`: the options a core declares), in the text's plural form;
    // without it the plain description, which names no number.
    const count = props.entry.count
    if (count !== undefined) return t(msg.count(k), { n: count }, count)
    switch (k) {
      // The Google account and its space (#31): the sync's live status (cloudState.ts).
      case 'cloud.acct':
        return cloudAccountText()
      case 'cloud.space':
        return cloudSpaceText()
      // r11 «Cloud»: the name alone; its words are only the search's.
      case 'cloud.sgames':
        return ''
      case 'about.upd': {
        const s = updates?.status.value
        if (!s) return ''
        const line = updateLine(s, ms => saveWhenLabel(ms))
        if (!line) return ''
        return 'error' in line ? errorText(line.error) : t(line.key, line.params ?? {})
      }
      case 'about.ver':
        return t('settings.about.ver.desc', { version: version.value })
      // The consoles, then the core's version from cores.lock when this build ships it.
      case 'about.emgba':
      case 'about.emds':
      case 'about.emaz':
        return coreVersion.value
          ? `${plainDesc(k)} · ${t('settingsUi.coreVersion', { v: coreVersion.value })}`
          : plainDesc(k)
      default:
        return plainDesc(k)
    }
  })
  /** The description: the row's own words, then why an option this console's games cannot use is
   * unavailable. Why the row is locked goes after its lock (`locked`), «Prossimamente» in its
   * Badge (SettingRow `soon`). */
  const desc = computed(() =>
    [baseDesc.value, ...options.value.flatMap(o => (o.why ? [o.why] : []))]
      .filter(Boolean)
      .join(' '),
  )
  /** Why it cannot change at this level, after the lock; undefined when it can. */
  const locked = computed(() => (state.value.reason ? t(state.value.reason) : undefined))
  /** Not there yet and nothing else locks it: «Prossimamente». */
  const soon = computed(() => state.value.notYet && !state.value.reason)

  /** A file row with no file chosen says so beside its button («Nessuna immagine scelta»). */
  const noneKey = computed(() => backendKey(`settings.${key.value}.value.none`))
  const noFile = computed(() =>
    props.entry.kind.type === 'file' && !value.value && te(noneKey.value) ? t(noneKey.value) : '',
  )

  /** A file row with its own picker and a file chosen shows the file's name («crt.slangp»). */
  const fileName = computed(() =>
    props.entry.kind.type === 'file' && FILE_PICKERS[key.value] ? chosenFileName(value.value) : '',
  )

  /** The copy of the background image (`video.surroundImg`'s value: a hash name, never a path),
   * '' when none is chosen. The tile and the row both follow it. */
  const imageFile = computed(() => {
    if (key.value === 'video.surroundImg') return typeof value.value === 'string' ? value.value : ''
    if (key.value === 'video.surround') {
      const v = props.imageRow?.value
      return typeof v === 'string' ? v : ''
    }
    return ''
  })

  /** The name the chosen image was picked under (`settings_background_name`), once it is read.
   * Null when none is kept: the row then says that an image is chosen. */
  const imageLabel = ref<string | null>(null)
  if (key.value === 'video.surroundImg')
    watch(
      imageFile,
      file => {
        imageLabel.value = null
        if (!file) return
        report(
          emu.settings.backgroundName(file).then(label => {
            if (imageFile.value === file) imageLabel.value = label
          }),
        )
      },
      { immediate: true },
    )

  /** The row's file name for a chosen background image; «Immagine scelta» while the name is read
   * or when it is not kept. */
  const imageState = computed(() =>
    key.value === 'video.surroundImg' && imageFile.value
      ? imageLabel.value || t('settings.video.surroundImg.value.chosen')
      : '',
  )

  /** The thumbnail of the chosen image, drawn in the «Immagine tua» tile (`video.surround`). */
  const thumb = computed(() =>
    key.value === 'video.surround' && imageFile.value ? backgroundThumbUrl(imageFile.value) : null,
  )

  /** What a file row says beside its button: the file's name, else the chosen image's name, else
   * that none is. */
  const fileState = computed(() => fileName.value || imageState.value || noFile.value)

  const buttonText = computed(() => {
    const k = key.value
    // Another image replaces a chosen one («Seleziona altra immagine»).
    if (k === 'video.surroundImg' && imageFile.value)
      return t('settings.video.surroundImg.buttonOther')
    // Both open the Cloud section, where the sign-in and «Esci» are.
    if (k === 'cloud.acct')
      return cloud.status?.signedIn
        ? t('settings.cloud.acct.value.open')
        : t('settings.cloud.acct.value.signIn')
    // Both editor rows say «Apri l'editor» (r11 «Righe che aprono gli editor»); the quick menu's
    // G09 keeps `screens.custom`'s own «Personalizza gli schermi».
    if (props.entry.kind.type === 'screenLayout') return t('settings.touch.tedit.button')
    const button = backendKey(
      `settings.${k}.buttons.${biosStatus(k) === 'builtin' ? 'use' : 'replace'}`,
    )
    if (k.startsWith('bios.') && te(button)) return t(button)
    return te(msg.button(k)) ? t(msg.button(k)) : ''
  })

  /** The options this device offers (a choice may have some for another device only), then the
   * ones it found at run time, each shown by its own name (a device's). */
  const options = computed<RowOption[]>(() => {
    const fixed = offeredOptions(props.entry)
    return [
      ...fixed.map(id => ({
        id,
        text: optionText(id),
        desc: te(msg.optionDesc(key.value, id)) ? t(msg.optionDesc(key.value, id)) : '',
        notYet: optionNotYet(props.entry, id),
        why: optionUnavailable(props.entry, id, props.console ?? null)
          ? t(msg.optionWhy(key.value, id))
          : undefined,
      })),
      ...runtimeOptions(fixed, found.value).map(id => ({ id, text: id, desc: '', notYet: false })),
    ]
  })

  return {
    key,
    value,
    state,
    name,
    desc,
    locked,
    soon,
    noFile,
    fileName,
    fileState,
    buttonText,
    options,
    thumb,
  }
}
