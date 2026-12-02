// The Rust packages a branch changed, for `scripts/check --fast` (its `cargo test` runs only those).
//
// A change is every file that differs between the working tree and the point where the branch left
// develop: the branch's commits, staged, unstaged and untracked files alike. That point is the merge
// base of HEAD with develop or origin/develop, the newer of the two (a local develop that was not
// pulled would otherwise count develop's own newer commits as the branch's). A file belongs to the
// workspace member whose folder holds it (the members and their names come from `cargo metadata`,
// so a new member is mapped without touching this file), or to the members that read it from
// outside their folder: an `include_str!` / `include_bytes!` path (found by reading the members'
// sources) or a file in OUTSIDE_INPUTS below. A shared manifest (the root Cargo.toml, Cargo.lock,
// clippy.toml, .cargo/, the toolchain file) changes every package: `--workspace`.
//
// Usage:
//   node scripts/rust-packages.mjs changed       one cargo argument per line: `-p <name>` for each
//                                                changed package, `--workspace` when a shared manifest
//                                                changed or there is no develop to compare with,
//                                                nothing when no Rust package changed
//   node scripts/rust-packages.mjs --self-test   the mapping on fixtures, then every member's folder
//                                                and every file a member includes from outside it
//                                                mapped to that member (a step of scripts/check)
//
// Cannot see: a file a test reads at run time from outside its package that OUTSIDE_INPUTS does not
// list (a path built from CARGO_MANIFEST_DIR), and a test of another package broken by the change
// (a package that depends on a changed one is not tested; clippy --all-targets still compiles it).

import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, posix, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))

const SHARED = /^(Cargo\.toml|Cargo\.lock|clippy\.toml|rust-toolchain(\.toml)?|\.cargo\/.*)$/

// Files outside a member's folder that its tests read at run time, by a path the source scan below
// cannot follow: the Rust ↔ TypeScript contract compares the generated files byte for byte
// (crates/emudome-core/src/contract.rs, app/src-tauri/src/contract.rs), and the licences page
// reads THIRD_PARTY.md and LICENSE from the repository (app/src-tauri/src/about.rs).
const OUTSIDE_INPUTS = [
  { path: /^app\/src\/generated\/app\//, packages: ['emudome'] },
  { path: /^app\/src\/generated\/(?!app\/)/, packages: ['emudome-core'] },
  { path: /^(THIRD_PARTY\.md|LICENSE)$/, packages: ['emudome'] },
]

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
const tryGit = (...args) => {
  try {
    return git(...args)
  } catch {
    return null
  }
}

/** The workspace members: `{ name, dir }`, `dir` relative to the root with `/`. */
function workspaceMembers() {
  const meta = JSON.parse(
    execFileSync('cargo', ['metadata', '--no-deps', '--format-version', '1'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }),
  )
  const members = new Set(meta.workspace_members)
  return meta.packages
    .filter((p) => members.has(p.id))
    .map((p) => ({ name: p.name, dir: relative(root, dirname(p.manifest_path)).split(sep).join('/') }))
}

/** Every `.rs` file under a member's folder (target/ and gen/ left out). */
function rustFiles(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) return ['target', 'gen', 'node_modules'].includes(entry.name) ? [] : rustFiles(path)
    return entry.name.endsWith('.rs') ? [path] : []
  })
}

const INCLUDE = /include_(?:str|bytes)!\(\s*"([^"]+)"\s*\)/g

/** The files a member includes from outside its own folder, as `{ path, packages: [name] }`. */
function includedFromOutside(members) {
  return members.flatMap(({ name, dir }) =>
    rustFiles(dir).flatMap((file) =>
      [...readFileSync(join(root, file), 'utf8').matchAll(INCLUDE)]
        .map((m) => posix.normalize(posix.join(posix.dirname(file), m[1])))
        .filter((path) => !path.startsWith(`${dir}/`))
        .map((path) => ({ path, packages: [name] })),
    ),
  )
}

/** The member whose folder holds `path` (the deepest one), if any. */
function owner(path, members) {
  return members
    .filter(({ dir }) => path.startsWith(`${dir}/`))
    .sort((a, b) => b.dir.length - a.dir.length)[0]?.name
}

/** The cargo arguments for the changed `paths`: `--workspace`, `-p <name>` lines, or none. */
export function packagesFor(paths, members, outside) {
  if (paths.some((p) => SHARED.test(p))) return ['--workspace']
  const names = paths.flatMap((path) => [
    ...[owner(path, members)].filter(Boolean),
    ...outside
      .filter((input) => (typeof input.path === 'string' ? input.path === path : input.path.test(path)))
      .flatMap((input) => input.packages),
  ])
  return [...new Set(names)].sort().map((name) => `-p ${name}`)
}

/** Where the branch left develop: the newer merge base with develop / origin/develop, or null. */
function branchBase() {
  const bases = ['develop', 'origin/develop'].map((ref) => tryGit('merge-base', 'HEAD', ref)).filter(Boolean)
  if (bases.length === 0) return null
  return bases.reduce((a, b) => (tryGit('merge-base', '--is-ancestor', a, b) !== null ? b : a))
}

/** The files changed since `base`: committed, staged, unstaged, deleted, renamed (both names), untracked. */
function changedPaths(base) {
  const lines = (text) => text.split('\n').filter(Boolean)
  return [
    ...lines(git('diff', '--name-only', '--no-renames', base)),
    ...lines(git('ls-files', '--others', '--exclude-standard')),
  ]
}

function selfTest(members, outside) {
  const fixture = [
    { name: 'a', dir: 'crates/a' },
    { name: 'app', dir: 'app/src-tauri' },
    { name: 'inner', dir: 'app/src-tauri/inner' },
  ]
  const fixtureOutside = [{ path: 'shared.lock', packages: ['a'] }, { path: /^app\/src\/gen\//, packages: ['app'] }]
  const cases = [
    ['a file of a member', ['crates/a/src/lib.rs'], ['-p a']],
    ['two members, sorted, once each', ['crates/a/x.rs', 'app/src-tauri/y.rs', 'crates/a/z.rs'], ['-p a', '-p app']],
    ['the deepest member', ['app/src-tauri/inner/src/lib.rs'], ['-p inner']],
    ['a frontend file', ['app/src/App.vue', 'README.md'], []],
    ['a folder that only starts like a member', ['crates/ab/src/lib.rs'], []],
    ['an outside input by name', ['shared.lock'], ['-p a']],
    ['an outside input by pattern', ['app/src/gen/x.ts'], ['-p app']],
    ['the root manifest', ['crates/a/src/lib.rs', 'Cargo.toml'], ['--workspace']],
    ['the lock file', ['Cargo.lock'], ['--workspace']],
    ['cargo config', ['.cargo/config.toml'], ['--workspace']],
    ['a member manifest only', ['crates/a/Cargo.toml'], ['-p a']],
    ['nothing changed', [], []],
  ]
  const wrong = cases
    .filter(([, paths, expected]) => packagesFor(paths, fixture, fixtureOutside).join('|') !== expected.join('|'))
    .map(([name]) => name)
  // The real workspace: each member's own files and each file it includes from outside map to it.
  for (const { name, dir } of members) {
    if (!packagesFor([`${dir}/src/lib.rs`], members, outside).includes(`-p ${name}`)) wrong.push(`member ${name}`)
  }
  for (const { path, packages } of includedFromOutside(members)) {
    if (!packagesFor([path], members, outside).includes(`-p ${packages[0]}`)) wrong.push(`${path} → ${packages[0]}`)
  }
  for (const { packages } of OUTSIDE_INPUTS) {
    for (const name of packages) {
      if (!members.some((m) => m.name === name)) wrong.push(`OUTSIDE_INPUTS names ${name}, not a member`)
    }
  }
  if (wrong.length > 0) {
    console.error(`rust-packages self-test failed: ${wrong.join(', ')}`)
    return false
  }
  return true
}

function main() {
  const [command, ...rest] = process.argv.slice(2)
  if (!['changed', '--self-test'].includes(command) || rest.length > 0) {
    console.error('usage: rust-packages.mjs changed | --self-test')
    return 2
  }
  const members = workspaceMembers()
  const outside = [...OUTSIDE_INPUTS, ...includedFromOutside(members)]
  if (command === '--self-test') return selfTest(members, outside) ? 0 : 1
  const base = branchBase()
  const args = base === null ? ['--workspace'] : packagesFor(changedPaths(base), members, outside)
  if (args.length > 0) console.log(args.join('\n'))
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main()
