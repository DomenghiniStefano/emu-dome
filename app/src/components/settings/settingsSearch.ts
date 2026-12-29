// The settings' search words. On the computer they live in one field, the top bar's, while the
// Settings section shows (package SCHERMATE «Ricerca nelle impostazioni», a11-033): the shell draws
// that field, SettingsView shows the results in the page. The phone keeps its own field over the
// list (a11-221). One SettingsView at a time reads and writes them; it empties them on mount and
// unmount, so another section never inherits a search.
import { reactive } from 'vue'

export const settingsSearch = reactive({ query: '' })
