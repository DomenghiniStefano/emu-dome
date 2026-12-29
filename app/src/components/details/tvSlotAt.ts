// The focus is on a quick save's row in the game's details: the TV keys' bar then says what A and
// X do there (shell/tvHints.ts, a03-027). Written by DetailsSaves as the focus moves.
import { ref } from 'vue'

export const tvSlotAt = ref(false)

// The same for a cheat's switch in the «Trucchi» tab (a03-107). Written by CheatsPanel.
export const tvCheatAt = ref(false)
