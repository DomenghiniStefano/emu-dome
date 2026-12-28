// The folders whose E01 Banner was closed (package DS.md «Banner»: closed, it comes back at the
// next start if the problem is still there): kept for the run, outside the view, so going to
// another section and back does not bring it back. Kept by folder and problem: the same folder
// with another problem (unreachable, then its permission taken back) shows its Banner again.
import { reactive } from 'vue'
import type { UnreachableFolder } from './libraryView'

type Problem = Pick<UnreachableFolder, 'path' | 'access'>

const closed = reactive(new Set<string>())
const keyOf = (f: Problem) => `${f.access}\n${f.path}`

export const closedFolders = {
  has: (f: Problem) => closed.has(keyOf(f)),
  close: (f: Problem) => void closed.add(keyOf(f)),
  clear: () => closed.clear(),
}
