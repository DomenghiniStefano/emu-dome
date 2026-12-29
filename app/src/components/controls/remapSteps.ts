// Whether C02 is open with more than one voice in its scope bar: L2 / R2 step through them there
// (ControlsRemap's nav section), so the TV keys' bar names them (settings/tvSettingsKeys.ts
// `levels`, written by SettingsView, which hosts C02 but does not see its bar).
import { ref } from 'vue'

export const remapSteps = ref(false)
