// The folders whose E01 Banner was closed (package DS.md «Banner»: closed, it comes back at the
// next start if the problem is still there): kept for the run, outside the view, so going to
// another section and back does not bring it back.
import { reactive } from 'vue'

export const closedFolders = reactive(new Set<string>())
