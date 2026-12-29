// The update manifest of a release (Trello #44): the `latest.json` the installed apps read
// (emudome-platform/src/updater.rs, `DEFAULT_ENDPOINT`: the newest GitHub release that is not a
// pre-release), and the check that a release build has its signing keys. docs/release.md says
// when each runs.
//
//   node scripts/updater-manifest.mjs check-env
//       Run by app/src-tauri/package/updater.json before the release build: the private key
//       (TAURI_SIGNING_PRIVATE_KEY, its content or a path) and the public key the app is built with
//       (EMUDOME_UPDATER_PUBKEY) are set, and a key file is outside the repository (licence rule 6:
//       no key in the repository). Prints no value.
//   node scripts/updater-manifest.mjs build <platform> [tauri build options...]
//       The release build (app/package.json `package:windows:release`, `package:linux:release`):
//       `tauri build` with the platform's package config, package/updater.json, and a temporary
//       config holding EMUDOME_UPDATER_PUBKEY as `plugins.updater.pubkey`. The Tauri CLI checks the
//       installer's signature against that key once it is signed and stops on an empty one, while
//       tauri.conf.json keeps it empty (the app takes the key at build time, updater.rs). The key is
//       public; the temporary file is deleted after the build.
//   node scripts/updater-manifest.mjs write --version V --out FILE [--notes TEXT] [--tag T] <platform>=<file>...
//       Writes the manifest for release v<V>: for each platform (windows-x86_64, linux-x86_64) the
//       package the updater installs (the NSIS setup .exe, the .AppImage), its signature (the
//       `.sig` file Tauri writes beside it) and its download address on the release
//       (https://github.com/DomenghiniStefano/emu-dome/releases/download/<T>/<file name>; T is `v<V>`
//       unless --tag names another: a test build's `stage-v<V>`).
//       The manifest's `notes` are V's lines of `release-notes.json`, English then Italian (`notesText`);
//       --notes (else «EmuDome V») only when the file has no complete entry for V, which is said.
//       Refuses a version that is not the one in Cargo.toml (scripts/versions.mjs), or a missing
//       signature.
//   node scripts/updater-manifest.mjs --self-test
//       Each rule on a broken input first.
//
// Blind spots: it cannot see whether the files were uploaded to the release under these names,
// nor whether the signature matches the public key the app was built with (the app checks that
// before installing, and refuses a mismatch).

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { currentVersion } from './versions.mjs'
import { entryProblems, playText, readNotes } from './release-notes.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const RELEASES = 'https://github.com/DomenghiniStefano/emu-dome/releases/download'
const PLATFORMS = ['windows-x86_64', 'linux-x86_64']

class Failure extends Error {}
const fail = message => {
  throw new Failure(message)
}

/** The problems of the release build's environment, as sentences; empty when it is ready. */
export function envProblems(env, root = ROOT) {
  const problems = []
  const key = env.TAURI_SIGNING_PRIVATE_KEY ?? ''
  if (key.trim() === '')
    problems.push('TAURI_SIGNING_PRIVATE_KEY is not set (the private key, or the path of its file)')
  else if (!key.includes('\n') && fs.existsSync(key)) {
    const rel = path.relative(root, path.resolve(key))
    if (!rel.startsWith('..') && !path.isAbsolute(rel))
      problems.push('TAURI_SIGNING_PRIVATE_KEY names a file inside the repository: keep it outside')
  }
  if ((env.EMUDOME_UPDATER_PUBKEY ?? '').trim() === '')
    problems.push('EMUDOME_UPDATER_PUBKEY is not set (the public key: the app checks updates with it)')
  return problems
}

/** The environment's problems as the one message check-env and build stop with. */
const signingProblems = problems => `release signing:\n  ${problems.join('\n  ')}\n  (docs/release.md)`

/** The Tauri config that hands the CLI the public key (see `build` above). */
export function pubkeyConfig(pubkey) {
  return { plugins: { updater: { pubkey: pubkey.trim() } } }
}

function runBuild([platform, ...extra], env = process.env) {
  if (!PLATFORMS.includes(platform)) fail(`build: unknown platform ${platform} (${PLATFORMS.join(', ')})`)
  const problems = envProblems(env)
  if (problems.length > 0) fail(signingProblems(problems))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emudome-updater-pubkey-'))
  const config = path.join(dir, 'updater-pubkey.json')
  try {
    fs.writeFileSync(config, JSON.stringify(pubkeyConfig(env.EMUDOME_UPDATER_PUBKEY)))
    const args = ['tauri', 'build', '--config', `src-tauri/package/${platform}.json`]
    args.push('--config', 'src-tauri/package/updater.json', '--config', config, ...extra)
    // pnpm is a .cmd on Windows: only a shell runs it there, and the shell needs the quotes.
    const windows = process.platform === 'win32'
    const result = spawnSync('pnpm', windows ? args.map(a => `"${a}"`) : args, {
      cwd: path.join(ROOT, 'app'),
      stdio: 'inherit',
      shell: windows,
    })
    if (result.status !== 0) fail(`tauri build failed (${result.error?.message ?? `exit ${result.status}`})`)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

/** The manifest for `version`, from `{ platform: { file, signature } }`. */
export function manifest({ version, notes, date, packages, tag = `v${version}` }) {
  const platforms = {}
  for (const [platform, { file, signature }] of Object.entries(packages)) {
    if (!PLATFORMS.includes(platform)) fail(`unknown platform ${platform} (${PLATFORMS.join(', ')})`)
    if (!signature || signature.trim() === '') fail(`${platform}: the signature is empty`)
    platforms[platform] = {
      signature: signature.trim(),
      url: `${RELEASES}/${tag}/${encodeURIComponent(path.basename(file))}`,
    }
  }
  if (Object.keys(platforms).length === 0) fail('no package given (<platform>=<file>)')
  return { version, notes, pub_date: date, platforms }
}

/** The manifest's `notes` of `version`: the field is one string for every user, so both languages,
 * each under its name, English (the default) first. Without a complete entry, `fallback`. */
export function notesText(notes, version, fallback = `EmuDome ${version}`) {
  const problems = entryProblems(notes, version)
  if (problems.length > 0) {
    console.warn(`updater-manifest: ${problems.join('; ')}\n  notes: ${fallback}`)
    return fallback
  }
  const { en, it } = notes[version]
  return `English\n${playText(en)}\n\nItaliano\n${playText(it)}`
}

function parseWrite(args) {
  const opts = { packages: {} }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--version') opts.version = args[++i]
    else if (a === '--out') opts.out = args[++i]
    else if (a === '--notes') opts.notes = args[++i]
    else if (a === '--tag') opts.tag = args[++i]
    else if (a.includes('=')) {
      const [platform, file] = [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]
      opts.packages[platform] = file
    } else fail(`unknown argument ${a}`)
  }
  if (!opts.version) fail('--version is missing')
  if (!opts.out) fail('--out is missing')
  return opts
}

function runWrite(args, version = currentVersion, releaseNotes = readNotes) {
  const opts = parseWrite(args)
  const built = version()
  if (built !== opts.version) fail(`--version ${opts.version} is not Cargo.toml's ${built}: build the release first`)
  const packages = {}
  for (const [platform, file] of Object.entries(opts.packages)) {
    if (!fs.existsSync(file)) fail(`${platform}: ${file} does not exist`)
    const sig = `${file}.sig`
    if (!fs.existsSync(sig))
      fail(`${platform}: ${sig} does not exist (built without package/updater.json?)`)
    packages[platform] = { file, signature: fs.readFileSync(sig, 'utf8') }
  }
  const out = manifest({
    version: opts.version,
    notes: notesText(releaseNotes(), opts.version, opts.notes),
    date: new Date().toISOString(),
    packages,
    tag: opts.tag,
  })
  fs.writeFileSync(opts.out, `${JSON.stringify(out, null, 2)}\n`)
  console.log(`wrote ${opts.out}: ${Object.keys(out.platforms).join(', ')}`)
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emudome-updater-manifest-'))
  const caught = []
  const expectFail = (what, f) => {
    try {
      f()
    } catch (e) {
      if (e instanceof Failure) {
        caught.push(what)
        return
      }
      throw e
    }
    throw new Error(`self-test: ${what} was not refused`)
  }
  try {
    // Environment.
    const inside = path.join(ROOT, 'LICENSE')
    const ok = { TAURI_SIGNING_PRIVATE_KEY: 'untrusted comment\nKEY', EMUDOME_UPDATER_PUBKEY: 'PUB' }
    if (envProblems(ok).length !== 0) throw new Error('self-test: a ready environment was refused')
    for (const [what, env] of [
      ['no private key', { EMUDOME_UPDATER_PUBKEY: 'PUB' }],
      ['no public key', { TAURI_SIGNING_PRIVATE_KEY: 'KEY\nX' }],
      ['a key file in the repository', { ...ok, TAURI_SIGNING_PRIVATE_KEY: inside }],
    ]) {
      expectFail(what, () => {
        const p = envProblems(env)
        if (p.length > 0) fail(p.join('; '))
      })
    }
    // Build: the public key as the CLI reads it, a platform it does not know refused before anything runs.
    if (pubkeyConfig(' PUB\n').plugins.updater.pubkey !== 'PUB')
      throw new Error('self-test: the public key is not handed over trimmed')
    expectFail('an unknown build platform', () => runBuild(['darwin-aarch64'], ok))
    expectFail('a build without keys', () => runBuild(['windows-x86_64'], {}))
    // Manifest.
    const exe = path.join(dir, 'EmuDome_0.0.2_x64-setup.exe')
    fs.writeFileSync(exe, 'installer')
    const built = () => '0.0.2'
    const entry = () => ({ '0.0.2': { en: ['A', 'B'], it: ['C'] } })
    const none = () => ({})
    const out = path.join(dir, 'latest.json')
    expectFail('a missing signature', () =>
      runWrite(['--version', '0.0.2', '--out', out, `windows-x86_64=${exe}`], built, entry),
    )
    fs.writeFileSync(`${exe}.sig`, 'SIG\n')
    expectFail('another version', () =>
      runWrite(['--version', '0.0.3', '--out', out, `windows-x86_64=${exe}`], built, entry),
    )
    expectFail('an unknown platform', () =>
      runWrite(['--version', '0.0.2', '--out', out, `darwin-aarch64=${exe}`], built, entry),
    )
    expectFail('no package', () => runWrite(['--version', '0.0.2', '--out', out], built, entry))
    const args = ['--version', '0.0.2', '--out', out, `windows-x86_64=${exe}`]
    runWrite([...args, '--notes', 'by hand'], built, entry)
    const written = JSON.parse(fs.readFileSync(out, 'utf8'))
    const win = written.platforms['windows-x86_64']
    if (
      written.version !== '0.0.2' ||
      win.signature !== 'SIG' ||
      win.url !== `${RELEASES}/v0.0.2/EmuDome_0.0.2_x64-setup.exe`
    )
      throw new Error(`self-test: unexpected manifest ${JSON.stringify(written)}`)
    // Notes: the version's entry wins over --notes; without a complete one, --notes, else the name.
    const notesOf = (extra, releaseNotes) => {
      runWrite([...args, ...extra], built, releaseNotes)
      return JSON.parse(fs.readFileSync(out, 'utf8')).notes
    }
    const half = () => ({ '0.0.2': { en: ['A'] } })
    for (const [what, got, want] of [
      ['the entry', written.notes, 'English\n• A\n• B\n\nItaliano\n• C'],
      ['no entry', notesOf(['--notes', 'by hand'], none), 'by hand'],
      ['half an entry', notesOf(['--notes', 'by hand'], half), 'by hand'],
      ['nothing', notesOf([], none), 'EmuDome 0.0.2'],
    ])
      if (got !== want) throw new Error(`self-test: notes, ${what}: ${JSON.stringify(got)}`)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
  console.log(`self-test: all ${caught.length} broken inputs caught`)
}

const [command, ...rest] = process.argv.slice(2)
try {
  if (command === 'check-env') {
    const problems = envProblems(process.env)
    if (problems.length > 0) fail(signingProblems(problems))
    console.log('release signing: the private and the public update keys are set.')
  } else if (command === 'build') runBuild(rest)
  else if (command === 'write') runWrite(rest)
  else if (command === '--self-test') selfTest()
  else fail('usage: updater-manifest.mjs check-env | build <platform> | write --version V --out FILE [--notes T] <platform>=<file>... | --self-test')
} catch (e) {
  if (!(e instanceof Failure)) throw e
  console.error(`updater-manifest: ${e.message}`)
  process.exit(1)
}
