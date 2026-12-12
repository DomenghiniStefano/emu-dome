// The libretro cores, pinned by cores.lock (repo root): one implementation for every platform.
// The fetch scripts (fetch-cores.ps1, fetch-cores.sh, fetch-cores-android.ps1) call this file, the
// packaging configs (app/src-tauri/package/) call `verify`, and scripts/check calls `check`.
//
//   node scripts/cores.mjs fetch    [--platform P] [--cores a,b] [--lock file] [--work-dir D] [--jobs N]
//                                   [--build]
//       Downloads each core's archive, checks its sha256, takes the listed files out of it, checks
//       theirs, and writes them (temp file + rename). Also the core's licence file at the pinned
//       commit, sha256-checked. A file already in place with the right hash is kept. On any
//       mismatch: the core's files for that platform are deleted and the command fails.
//       A platform entry with `built` (a core EmuDome builds from source, e.g. mGBA) is downloaded
//       from EmuDome's own GitHub release of that build (`built.release`: library, licence and
//       notices, each by its file name, each sha256-checked); when that fails, or the entry names
//       no release, it is built as `build` does. --build: the `built` entries are built from source
//       even when their files are in place or downloadable (to reproduce a pin, or make a new one).
//       Default platform: this machine's (windows-x86_64 / linux-x86_64). Default cores: the ones
//       cores.lock ships on that platform (`ship: true` and an entry for it that is not
//       `ship_debug`), and, on Android only, the platform's `ship_debug` ones (packaged in debug
//       APKs only); a desktop `ship_debug` entry (Azahar for Windows: a desktop debug build loads
//       it from cores/, no installer carries it) is fetched with `--cores azahar`; `--cores all`
//       for every core with an entry for the platform.
//   node scripts/cores.mjs build    [--platform P] [--cores a,b] [--work-dir D] [--jobs N]
//       Builds the cores cores.lock builds from source (`built` entries) for the platform, always,
//       from the pinned source archive (scripts/core-build.mjs says how), and installs the result
//       only if its sha256 is the one cores.lock pins. Wrapped by scripts/build-mgba.ps1 / .sh.
//       --jobs: parallel compile jobs (default 2); --work-dir: download and build folder.
//   node scripts/cores.mjs verify   --platform P [--cores a,b] [--package]
//       Checks the files on disk against cores.lock, downloads nothing. --package (run by the
//       packaging configs before bundling): the shipped cores, cores/SOURCES.md up to date, and
//       no `url_stable: false` entry unless EMUDOME_ALLOW_UNSTABLE_CORES=1 (a local test package;
//       today only mGBA for Linux, until it is built from source there, Trello #92).
//   node scripts/cores.mjs generate
//       Writes the files derived from cores.lock: cores/SOURCES.md (the source offer shipped next
//       to the cores), app/src-tauri/package/<platform>.json (the desktop bundle lists) and
//       crates/emudome-platform/android/licence-assets.json (the licence texts of an APK, #322: what the
//       Gradle task emudomeLicences copies into the APK's assets, the shipped cores' only).
//   node scripts/cores.mjs check [--self-test]
//       Offline, in scripts/check: cores.lock is well formed, the derived files are what
//       `generate` would write, tauri.conf.json lists no resource of its own, the Gradle build
//       reads cores.lock, the app's Android project (app/src-tauri/gen/android, versioned) is
//       there and adds no jniLibs folder of its own (the cores reach the APK only through the
//       platform library's Gradle build), that build reads licence-assets.json (equal to what the lock gives,
//       like the other derived files) and the repository's licence texts are there, THIRD_PARTY.md names every core's commit, the build
//       scripts a built core names exist, its patches and the notices kept in the repository
//       (patches/) match their sha256, and no library installed in cores/ holds the bytes
//       scripts/core-forbidden.mjs lists (licence rule 4; a library not fetched is not scanned).
//       --self-test feeds each rule a broken copy first and fails if a rule does not fire.
//       Blind spots: it cannot tell whether a URL still serves the pinned bytes (only `fetch` can),
//       and THIRD_PARTY.md's prose is matched by the commit hash only. The Android project rule
//       reads gen/android/app/build.gradle.kts only: a jniLibs folder added another way (a plain
//       src/main/jniLibs/ with .so files, ignored by git) is not seen.
//
// No dependency: Node's fetch, crypto and zlib (zip archives are read here, store and deflate).

import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

import { BuildFailure, buildCore } from './core-build.mjs'
import { WINDOW, fingerprint, forbiddenIn, scan } from './core-forbidden.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const LOCK = path.join(ROOT, 'cores.lock')
const SOURCES = path.join(ROOT, 'cores', 'SOURCES.md')
const PACKAGE_DIR = path.join(ROOT, 'app', 'src-tauri', 'package')
const TAURI_CONF = path.join(ROOT, 'app', 'src-tauri', 'tauri.conf.json')
const GRADLE = path.join(ROOT, 'crates', 'emudome-platform', 'android', 'build.gradle.kts')
const ANDROID_ASSETS = path.join(ROOT, 'crates', 'emudome-platform', 'android', 'licence-assets.json')
const APP_GRADLE =path.join(ROOT, 'app', 'src-tauri', 'gen', 'android', 'app', 'build.gradle.kts')
const THIRD_PARTY = path.join(ROOT, 'THIRD_PARTY.md')
const EMUDOME_REPO = 'https://github.com/DomenghiniStefano/emu-dome'

const DESKTOP = ['windows-x86_64', 'linux-x86_64']
const PLATFORMS = [...DESKTOP, 'android-arm64-v8a']
const ALLOW_UNSTABLE = 'EMUDOME_ALLOW_UNSTABLE_CORES'

class Failure extends Error {}
const fail = message => {
  throw new Failure(message)
}

// --- Paths (relative to the repo root, with forward slashes: they also go into the configs)

/** Folder of a platform's libraries: where the app and the Android build look for them. */
const libraryDir = platform =>
  platform.startsWith('android-') ? `cores/android/${platform.slice('android-'.length)}` : 'cores'

/** Folder of a platform's licence files (kept apart: the same name differs per platform). */
const noticesDir = platform => `cores/notices/${platform}`

/** Every file a core installs for a platform: library, licence, notices from the archive. */
const installedFiles = (core, platform) => {
  const build = core.builds[platform]
  return [
    { path: `${libraryDir(platform)}/${build.library.file}`, sha256: build.library.sha256 },
    { path: `${noticesDir(platform)}/${core.license.file}`, sha256: core.license.sha256 },
    ...build.notices.map(n => ({ path: `${noticesDir(platform)}/${n.file}`, sha256: n.sha256 })),
  ]
}

const abs = relative => path.join(ROOT, ...relative.split('/'))

/**
 * Whether a build for `platform` ships the core: `ship` on, an entry for the platform, and that
 * entry not `ship_debug` unless the build is a debug one (`debug`). A core shipped on some platforms
 * only has entries for those. The same rule as emudome-platform's `ships` and the Gradle build's.
 */
const shipsOn = (core, platform, debug = false) => {
  const entry = core.builds[platform]
  return core.ship === true && entry !== undefined && (entry.ship_debug !== true || debug)
}

/**
 * The download folder of the GitHub release a built core's files are published to: one release per
 * core and pinned commit, named `cores-<core>-<first 7 characters of the commit>` (docs/release.md).
 */
const releaseFolder = (id, core) =>
  `${EMUDOME_REPO}/releases/download/cores-${id}-${(core.source?.commit ?? '').slice(0, 7)}/`

// --- The lock

const HEX64 = /^[0-9a-f]{64}$/
const HEX40 = /^[0-9a-f]{40}$/
const FILE_NAME = /^[A-Za-z0-9._-]+$/

/** The problems of a parsed lock, as sentences; empty when it is well formed. */
const lockProblems = lock => {
  const problems = []
  const need = (ok, what) => {
    if (!ok) problems.push(what)
  }
  need(lock?.schema === 1, 'schema must be 1')
  const cores = Object.entries(lock?.cores ?? {})
  need(cores.length > 0, 'no cores')
  for (const [id, core] of cores) {
    const at = `cores.${id}`
    need(typeof core.name === 'string', `${at}.name missing`)
    need(typeof core.ship === 'boolean', `${at}.ship must be true or false`)
    need(typeof core.spdx === 'string', `${at}.spdx missing`)
    need(/^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(core.source?.repo ?? ''), `${at}.source.repo`)
    need(HEX40.test(core.source?.commit ?? ''), `${at}.source.commit must be a full commit hash`)
    need(typeof core.source?.version === 'string', `${at}.source.version missing`)
    need(
      core.source?.archive === undefined || HEX64.test(core.source?.archive_sha256 ?? ''),
      `${at}.source.archive needs archive_sha256`,
    )
    // A cleaned source (Azahar, #268): the archive is EmuDome's tarball made from the official one by
    // scripts/azahar-source.mjs, which applies the patches and removes paths. So the patches are named
    // there and never also in build.patches (they would be applied twice).
    if (core.source?.clean !== undefined) {
      const clean = core.source.clean
      const ct = `${at}.source.clean`
      need(/^https:\/\//.test(clean.from ?? ''), `${ct}.from (the official archive)`)
      need(HEX64.test(clean.from_sha256 ?? ''), `${ct}.from_sha256`)
      need(HEX64.test(clean.tar_sha256 ?? ''), `${ct}.tar_sha256 (the plain tar of the cleaned archive)`)
      need(FILE_NAME.test(clean.top ?? ''), `${ct}.top (the archive's top folder)`)
      need(
        (core.source.archive ?? '').endsWith(`/${clean.top}.tar.xz`),
        `${ct}: source.archive must be <top>.tar.xz, the cleaned tarball`,
      )
      need(
        Array.isArray(clean.remove) && clean.remove.length > 0 && clean.remove.every(r => typeof r === 'string' && r !== '' && !r.startsWith('/') && !r.split('/').includes('..')),
        `${ct}.remove must list the paths taken out`,
      )
      need(typeof clean.compression === 'string', `${ct}.compression (the xz used)`)
      need(Array.isArray(clean.patches), `${ct}.patches must be a list`)
      for (const [i, patch] of (clean.patches ?? []).entries()) {
        need(
          /^patches\/[A-Za-z0-9._/-]+\.patch$/.test(patch?.file ?? '') && !patch.file.includes('..'),
          `${ct}.patches[${i}].file (a .patch under patches/)`,
        )
        need(HEX64.test(patch?.sha256 ?? ''), `${ct}.patches[${i}].sha256`)
      }
      need(
        (core.build?.patches ?? []).length === 0,
        `${at}.build.patches must be empty: source.clean.patches are already applied in the archive`,
      )
    }
    need(
      (core.license?.url ?? '').includes(core.source?.commit ?? '-'),
      `${at}.license.url must point at the pinned commit`,
    )
    need(HEX64.test(core.license?.sha256 ?? ''), `${at}.license.sha256`)
    need(FILE_NAME.test(core.license?.file ?? ''), `${at}.license.file`)
    const builds = Object.entries(core.builds ?? {})
    need(builds.length > 0, `${at}.builds empty`)
    if (builds.some(([, build]) => build.built !== undefined)) {
      // Built from source: the archive is what is built (and the source offer), `build` how.
      need(/^https:\/\//.test(core.source?.archive ?? ''), `${at}.source.archive: a built core needs its archive`)
      need(Array.isArray(core.build?.cmake), `${at}.build.cmake must be a list of CMake arguments`)
      need(typeof core.build?.target === 'string', `${at}.build.target missing`)
      need(FILE_NAME.test(core.build?.output ?? ''), `${at}.build.output (the library's name, no extension)`)
      need(typeof core.build?.license === 'string', `${at}.build.license (the licence file in the archive)`)
      need(
        Array.isArray(core.build?.scripts) && core.build.scripts.length > 0,
        `${at}.build.scripts must list the build scripts`,
      )
      need(
        core.build?.git_depth === undefined || Number.isInteger(core.build.git_depth),
        `${at}.build.git_depth must be a whole number`,
      )
      // The time the build writes into the core (SOURCE_DATE_EPOCH): the pinned commit's, in seconds.
      need(
        core.build?.source_date_epoch === undefined ||
          (Number.isInteger(core.build.source_date_epoch) && core.build.source_date_epoch > 0),
        `${at}.build.source_date_epoch must be the commit's time in seconds since 1970`,
      )
      // What the core's CMake would fetch at configure time: each pinned to a commit and its source
      // archive (the build feeds them to CMake offline), with its licence for the source offer.
      need(
        core.build?.dependencies === undefined || Array.isArray(core.build.dependencies),
        `${at}.build.dependencies must be a list`,
      )
      need(
        core.build?.links === undefined || core.build.links === 'skip',
        `${at}.build.links: "skip" (the archive's symbolic links are not created) or absent (refused)`,
      )
      // EmuDome's patches to the core (licence rule 3: kept recognisable), in the repository.
      need(
        core.build?.patches === undefined || Array.isArray(core.build.patches),
        `${at}.build.patches must be a list`,
      )
      for (const [i, patch] of (core.build?.patches ?? []).entries()) {
        need(
          /^patches\/[A-Za-z0-9._/-]+\.patch$/.test(patch?.file ?? '') && !patch.file.includes('..'),
          `${at}.build.patches[${i}].file (a .patch under patches/)`,
        )
        need(HEX64.test(patch?.sha256 ?? ''), `${at}.build.patches[${i}].sha256`)
      }
      for (const [i, dep] of (core.build?.dependencies ?? []).entries()) {
        const dt = `${at}.build.dependencies[${i}]`
        need(/^[A-Za-z0-9_-]+$/.test(dep?.name ?? ''), `${dt}.name (the FetchContent name)`)
        need(/^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(dep?.repo ?? ''), `${dt}.repo`)
        need(HEX40.test(dep?.commit ?? ''), `${dt}.commit must be a full commit hash`)
        need(
          /^https:\/\//.test(dep?.archive ?? '') && dep.archive.includes(dep.commit ?? '-'),
          `${dt}.archive must be the pinned commit's archive`,
        )
        need(HEX64.test(dep?.archive_sha256 ?? ''), `${dt}.archive_sha256`)
        need(typeof dep?.spdx === 'string', `${dt}.spdx (its licence)`)
      }
    }
    for (const [platform, build] of builds) {
      const bt = `${at}.builds.${platform}`
      need(PLATFORMS.includes(platform), `${bt}: unknown platform`)
      const isBuilt = build.built !== undefined
      if (isBuilt) {
        need(typeof build.built?.toolchain === 'string', `${bt}.built.toolchain missing`)
        // Windows: clang-cl of the Android NDK (the default), or Microsoft's cl.exe (core-build.mjs).
        need(
          build.built?.compiler === undefined || (build.built.compiler === 'msvc' && platform === 'windows-x86_64'),
          `${bt}.built.compiler: "msvc" on windows-x86_64 only, or absent (clang-cl)`,
        )
        need(build.url === undefined && build.sha256 === undefined, `${bt}: built from source, so no url / sha256`)
        // Optional (a new pin is built before it is published), but when named it is the release of
        // this core and commit: a re-pin that forgets to publish its build cannot point at the old one.
        need(
          build.built?.release === undefined || build.built.release === releaseFolder(id, core),
          `${bt}.built.release must be ${releaseFolder(id, core)}`,
        )
      } else {
        need(/^https:\/\//.test(build.url ?? ''), `${bt}.url`)
        need(typeof build.url_stable === 'boolean', `${bt}.url_stable must be true or false`)
        need(!build.url_stable || !build.url.includes('/latest/'), `${bt}: a latest/ URL is not stable`)
        need(HEX64.test(build.sha256 ?? ''), `${bt}.sha256`)
      }
      for (const [i, file] of [build.library, ...(build.notices ?? [])].entries()) {
        const ft = i === 0 ? `${bt}.library` : `${bt}.notices[${i - 1}]`
        // member: the file's path in the downloaded archive; for a built core, a notice's path in
        // the source archive, `output`, a file the build writes in its build folder, or `repo`, a
        // file kept in this repository under patches/ (its library is the build's output: none).
        const inside = name => typeof name === 'string' && !name.split('/').includes('..')
        need(
          (isBuilt && i === 0) ||
            inside(file?.member) ||
            (isBuilt && inside(file?.output)) ||
            (isBuilt && i > 0 && inside(file?.repo) && file.repo.startsWith('patches/')),
          `${ft}.member`,
        )
        need(FILE_NAME.test(file?.file ?? ''), `${ft}.file`)
        need(HEX64.test(file?.sha256 ?? ''), `${ft}.sha256`)
      }
      // ship_debug: this entry is for development builds only, on an entry of a shipped core: packaged
      // in debug APKs (the Gradle build and emudome-platform's `ships` read it), found in cores/ by a
      // desktop debug build and never in a release or a desktop package (packageConfig leaves it
      // out; the check below holds it). On a core that does not ship at all it would mean nothing.
      if (build.ship_debug !== undefined) {
        need(build.ship_debug === true, `${bt}.ship_debug must be true when present`)
        need(core.ship === true, `${bt}.ship_debug: only for a core whose ship is true (it narrows a shipped core's entry)`)
      }
      // The CMake arguments of this platform's build, after the core's (`build.cmake`).
      need(
        build.cmake === undefined || (Array.isArray(build.cmake) && build.cmake.every(a => typeof a === 'string')),
        `${bt}.cmake must be a list of CMake arguments`,
      )
      need(build.cmake === undefined || isBuilt, `${bt}.cmake: only a build from source takes CMake arguments`)
      need(Array.isArray(build.notices), `${bt}.notices must be a list`)
      need(
        !platform.startsWith('android-') || /^lib.+\.so$/.test(build.library?.file ?? ''),
        `${bt}.library.file: Android packages only lib*.so`,
      )
    }
  }
  return problems
}

const readLock = file => {
  const lock = JSON.parse(fs.readFileSync(file, 'utf8'))
  const problems = lockProblems(lock)
  if (problems.length > 0) fail(`${file} is not valid:\n  ${problems.join('\n  ')}`)
  return lock
}

// --- Hashes, downloads, zip

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

const fileSha256 = file => (fs.existsSync(file) ? sha256(fs.readFileSync(file)) : null)

const download = async url => {
  // A network error (no connection, DNS, TLS) is a failure like an HTTP error, not a crash.
  const response = await fetch(url, { headers: { 'User-Agent': 'emudome-fetch-cores' } }).catch(error =>
    fail(`${url}: ${error.cause?.message ?? error.message}`),
  )
  if (!response.ok) fail(`${url}: HTTP ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

/** The bytes of one member of a zip archive (stored or deflated), from its central directory. */
const unzipMember = (zip, name) => {
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (eocd < 0) fail('not a zip archive')
  const count = zip.readUInt16LE(eocd + 10)
  const start = zip.readUInt32LE(eocd + 16)
  const entries = Array.from({ length: count }).reduce(
    ({ offset, list }) => {
      if (zip.readUInt32LE(offset) !== 0x02014b50) fail('broken zip central directory')
      const nameLength = zip.readUInt16LE(offset + 28)
      const extraLength = zip.readUInt16LE(offset + 30)
      const commentLength = zip.readUInt16LE(offset + 32)
      const entry = {
        method: zip.readUInt16LE(offset + 10),
        size: zip.readUInt32LE(offset + 20),
        local: zip.readUInt32LE(offset + 42),
        name: zip.toString('utf8', offset + 46, offset + 46 + nameLength),
      }
      return { offset: offset + 46 + nameLength + extraLength + commentLength, list: [...list, entry] }
    },
    { offset: start, list: [] },
  ).list
  const entry = entries.find(e => e.name === name) ?? fail(`${name} is not in the archive`)
  if (zip.readUInt32LE(entry.local) !== 0x04034b50) fail('broken zip local header')
  const data = entry.local + 30 + zip.readUInt16LE(entry.local + 26) + zip.readUInt16LE(entry.local + 28)
  const raw = zip.subarray(data, data + entry.size)
  if (entry.method === 0) return Buffer.from(raw)
  if (entry.method === 8) return zlib.inflateRawSync(raw)
  return fail(`${name}: unsupported zip method ${entry.method}`)
}

/** Writes through a temp file and a rename: a reader never sees half a file. */
const writeAtomic = (file, bytes) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.part`
  const fd = fs.openSync(temp, 'w')
  try {
    fs.writeSync(fd, bytes)
    fs.fsyncSync(fd)
  } finally {
    fs.closeSync(fd)
  }
  fs.renameSync(temp, file)
}

const checked = (what, bytes, expected) => {
  const actual = sha256(bytes)
  if (actual !== expected) fail(`${what}: sha256 ${actual}, cores.lock says ${expected}`)
  return bytes
}

// --- Commands

const hostPlatform = () => {
  const key = `${process.platform}-${process.arch}`
  const known = { 'win32-x64': 'windows-x86_64', 'linux-x64': 'linux-x86_64' }
  return known[key] ?? fail(`no default platform for ${key}: pass --platform (${PLATFORMS.join(', ')})`)
}

/**
 * The cores a command works on: --cores, else the ones shipped on the platform (`ship` and an entry
 * for it: a shipped core ships on the platforms it has an entry for) and, on Android, the platform's
 * `ship_debug` entries too (a debug APK packages them). A desktop `ship_debug` entry is never chosen
 * by default, so that the packaging check (`verify --package`) never asks for it: --cores names it.
 */
const selectCores = (lock, platform, wanted) => {
  const ids = Object.keys(lock.cores)
  const chosen =
    wanted === undefined
      ? ids.filter(id => shipsOn(lock.cores[id], platform, platform.startsWith('android-')))
      : wanted === 'all'
        ? ids.filter(id => lock.cores[id].builds[platform] !== undefined)
        : wanted.split(',').map(s => s.trim()).filter(Boolean)
  const unknown = chosen.filter(id => !ids.includes(id))
  if (unknown.length > 0) fail(`unknown core(s): ${unknown.join(', ')} (cores.lock has ${ids.join(', ')})`)
  const missing = chosen.filter(id => !lock.cores[id].builds[platform])
  if (missing.length > 0) fail(`cores.lock has no ${platform} build of: ${missing.join(', ')}`)
  return chosen
}

/**
 * Builds a core cores.lock builds from source and installs its files (library, licence, notices) when the
 * result has the pinned sha256; on any failure the core's files for the platform are removed.
 */
const buildAndInstall = async (id, core, platform, options) => {
  const files = installedFiles(core, platform)
  try {
    await buildCore({
      id,
      core,
      platform,
      workDir: options.workDir,
      jobs: options.jobs,
      // Same order as installedFiles: library, licence, notices.
      install: (library, licence, notices) => {
        const bytes = [library, licence, ...notices]
        files.forEach((f, i) => writeAtomic(abs(f.path), bytes[i]))
        console.log(`${id} (${platform}): ${files.map(f => f.path).join(', ')}`)
      },
    })
  } catch (error) {
    files.filter(f => fs.existsSync(abs(f.path))).forEach(f => fs.rmSync(abs(f.path)))
    if (error instanceof BuildFailure) fail(error.message)
    throw error
  }
}

/**
 * Downloads a built core's files from EmuDome's release of that build (`built.release` + each file's
 * name: library, licence, notices) and installs them only when every one has its pinned sha256.
 */
const downloadBuilt = async (id, core, platform) => {
  const files = installedFiles(core, platform)
  const bytes = []
  for (const f of files) {
    const url = `${core.builds[platform].built.release}${path.posix.basename(f.path)}`
    console.log(`${id} (${platform}): downloading ${url}`)
    bytes.push(checked(`${id} ${path.posix.basename(f.path)}`, await download(url), f.sha256))
  }
  files.forEach((f, i) => writeAtomic(abs(f.path), bytes[i]))
  console.log(`${id} (${platform}): ${files.map(f => f.path).join(', ')}`)
}

const fetchCore = async (id, core, platform, options) => {
  const build = core.builds[platform]
  const files = installedFiles(core, platform)
  if (build.built && options.build) {
    console.log(`${id} (${platform}): --build: building it from the pinned source`)
    await buildAndInstall(id, core, platform, options)
    return
  }
  if (files.every(f => fileSha256(abs(f.path)) === f.sha256)) {
    console.log(`${id} (${platform}): already in place, sha256 verified`)
    return
  }
  if (build.built) {
    if (build.built.release === undefined) {
      console.log(`${id} (${platform}): cores.lock names no release of this build: building it from source`)
    } else {
      try {
        await downloadBuilt(id, core, platform)
        return
      } catch (error) {
        if (!(error instanceof Failure)) throw error
        console.warn(`warning: ${id} (${platform}): ${error.message}; building it from source instead`)
      }
    }
    await buildAndInstall(id, core, platform, options)
    return
  }
  if (!build.url_stable) {
    console.warn(
      `warning: ${id} (${platform}) comes from a URL that changes with every upstream build;` +
        ' when it no longer serves the pinned bytes this fetch fails (see cores.lock).',
    )
  }
  try {
    console.log(`${id} (${platform}): downloading ${build.url}`)
    const archive = checked(`${id} archive`, await download(build.url), build.sha256)
    const [library, ...notices] = [build.library, ...build.notices].map(m =>
      checked(`${id} ${m.member}`, unzipMember(archive, m.member), m.sha256),
    )
    console.log(`${id}: downloading its licence ${core.license.url}`)
    const licence = checked(`${id} licence`, await download(core.license.url), core.license.sha256)
    // Same order as installedFiles: library, licence, notices.
    const bytes = [library, licence, ...notices]
    files.forEach((f, i) => writeAtomic(abs(f.path), bytes[i]))
    console.log(`${id} (${platform}): ${files.map(f => f.path).join(', ')}`)
  } catch (error) {
    files.filter(f => fs.existsSync(abs(f.path))).forEach(f => fs.rmSync(abs(f.path)))
    throw error
  }
}

const runFetch = async (lock, options) => {
  const platform = options.platform ?? hostPlatform()
  const errors = []
  for (const id of selectCores(lock, platform, options.cores)) {
    try {
      await fetchCore(id, lock.cores[id], platform, options)
    } catch (error) {
      if (!(error instanceof Failure)) throw error
      errors.push(`${id}: ${error.message}`)
    }
  }
  if (errors.length > 0) {
    fail(`FETCH FAILED, the files of these cores were removed:\n  ${errors.join('\n  ')}`)
  }
  console.log('Done: every file matches cores.lock.')
}

const runBuild = async (lock, options) => {
  const platform = options.platform ?? hostPlatform()
  const ids = selectCores(lock, platform, options.cores).filter(id => lock.cores[id].builds[platform].built)
  if (ids.length === 0) fail(`cores.lock builds no selected core from source for ${platform}`)
  for (const id of ids) await buildAndInstall(id, lock.cores[id], platform, options)
  console.log(`Done: ${ids.join(', ')} built for ${platform}, sha256 matching cores.lock.`)
}

const runVerify = (lock, options) => {
  const platform = options.platform ?? fail('verify needs --platform')
  const ids = selectCores(lock, platform, options.package ? undefined : options.cores)
  const problems = ids.flatMap(id =>
    installedFiles(lock.cores[id], platform).flatMap(f => {
      const actual = fileSha256(abs(f.path))
      if (actual === null) return [`${f.path} is missing (run the fetch script)`]
      return actual === f.sha256 ? [] : [`${f.path}: sha256 ${actual}, cores.lock says ${f.sha256}`]
    }),
  )
  if (options.package) {
    derivedFiles(lock)
      .filter(d => read(d.file) !== d.text)
      .forEach(d =>
        problems.push(`${path.relative(ROOT, d.file)} is out of date: run node scripts/cores.mjs generate`),
      )
    // A built core has no URL: only a downloaded one marked url_stable false is refused.
    const unstable = ids.filter(id => lock.cores[id].builds[platform].url_stable === false)
    if (unstable.length > 0 && process.env[ALLOW_UNSTABLE] !== '1') {
      problems.push(
        `${unstable.join(', ')}: pinned from a URL that is not stable (cores.lock url_stable false).` +
          ` A package to share needs a stable source; for a local test package set ${ALLOW_UNSTABLE}=1.`,
      )
    }
  }
  if (problems.length > 0) fail(`VERIFY FAILED (${platform}):\n  ${problems.join('\n  ')}`)
  console.log(`${platform}: ${ids.join(', ')} match cores.lock.`)
}

// --- Derived files

const shipped = lock => Object.entries(lock.cores).filter(([, core]) => core.ship)

const sourcesMarkdown = lock => {
  const line = (id, core) => {
    const builds = Object.entries(core.builds)
      .map(([platform, b]) =>
        (b.built
          ? `  - ${platform}: \`${b.library.file}\`, built by EmuDome from the source archive above with` +
            ` ${core.build.scripts.map(s => `\`${s}\``).join(' / ')} (${b.built.toolchain};` +
            ` sha256 \`${b.library.sha256}\`)` +
            (b.built.release ? `, published as ${b.built.release}${b.library.file}` : '')
          : `  - ${platform}: \`${b.library.file}\`, from ${b.url} (sha256 \`${b.sha256}\`)`) +
        (b.ship_debug === true ? '; development builds only, no release or installer carries this one' : ''),
      )
      .join('\n')
    const built = Object.values(core.builds).some(b => b.built)
    return [
      `## ${core.name} (${core.consoles})`,
      '',
      `- Licence: ${core.spdx}; its text is \`notices/${core.license.file}\`` +
        (Object.values(core.builds).some(b => b.notices.length > 0)
          ? ', and the licences of what it bundles are next to it.'
          : '.'),
      `- Source: ${core.source.repo}, commit \`${core.source.commit}\`` +
        ` (${core.source.ref}; version ${core.source.version}).`,
      core.source.archive
        ? `  Source archive of that commit: ${core.source.archive} (sha256 \`${core.source.archive_sha256}\`).`
        : `  Download it as ${core.source.repo}/archive/${core.source.commit}.zip`,
      ...(built
        ? [
            `  The build scripts and their CMake options are in ${EMUDOME_REPO}` +
              ` (\`cores.lock\`, \`scripts/core-build.mjs\`, ${core.build.scripts.map(s => `\`${s}\``).join(', ')}).`,
          ]
        : []),
      ...(built && core.source.clean
        ? [
            `  That archive is EmuDome's cleaned copy of the official tarball ${core.source.clean.from}` +
              ` (sha256 \`${core.source.clean.from_sha256}\`): the patches below applied, and these paths` +
              ` removed: ${core.source.clean.remove.map(r => `\`${r}\``).join(', ')}.` +
              ` Anyone can make it again with \`${core.source.clean.script}\` (\`node ${core.source.clean.script} make\`);` +
              ` its tar has sha256 \`${core.source.clean.tar_sha256}\` (compressed with ${core.source.clean.compression}).`,
          ]
        : []),
      ...(built && (core.build.patches ?? []).length > 0
        ? [
            '  EmuDome changes it with these patches, kept in the same repository and applied to that' +
              ' archive in this order (each says why):',
            ...core.build.patches.map(p => `  - \`${p.file}\` (sha256 \`${p.sha256}\`)`),
          ]
        : []),
      ...(built && (core.source.clean?.patches ?? []).length > 0
        ? [
            '  EmuDome changes it with these patches, kept in the same repository, applied in this order to the' +
              ' official tarball to make that archive (already applied in it; each says why):',
            ...core.source.clean.patches.map(p => `  - \`${p.file}\` (sha256 \`${p.sha256}\`)`),
          ]
        : []),
      ...(built && (core.build.dependencies ?? []).length > 0
        ? [
            '  It compiles in these libraries, each built from the source archive of its pinned commit:',
            ...core.build.dependencies.map(
              d =>
                `  - ${d.name} (${d.spdx}): ${d.repo}, commit \`${d.commit}\`; ${d.archive}` +
                ` (sha256 \`${d.archive_sha256}\`).`,
            ),
          ]
        : []),
      `- Builds:`,
      builds,
      '',
    ].join('\n')
  }
  return [
    '# Sources of the libretro cores',
    '',
    '<!-- Generated from cores.lock by `node scripts/cores.mjs generate`. Do not edit by hand. -->',
    '',
    'EmuDome ships these libretro cores as separate programs it loads at run time. Some are the',
    'upstream builds, downloaded; the others EmuDome builds from the upstream source, unmodified',
    'unless patches are named with it, and publishes in its own GitHub releases (said per build',
    'below). Each keeps its own licence, whose text is in `notices/`. The Corresponding Source of',
    'each binary is the upstream commit named below (for a build of EmuDome, the source archive of',
    'that commit, the patches and the build scripts named with it). If a link stops working, open',
    `an issue at ${EMUDOME_REPO}/issues and the project will provide that source.`,
    '',
    ...Object.entries(lock.cores)
      .filter(([, core]) => core.ship)
      .map(([id, core]) => line(id, core)),
  ].join('\n')
}

/**
 * The package formats of each desktop platform (Trello #44): the NSIS installer on Windows (its
 * settings in tauri.conf.json), an AppImage and a deb on Linux (built on Linux only).
 */
const PACKAGE_TARGETS = {
  'windows-x86_64': ['nsis'],
  'linux-x86_64': ['appimage', 'deb'],
}

/** The Tauri config merged by `tauri build --config` for one desktop platform. */
const packageConfig = (lock, platform) => {
  const resources = Object.fromEntries([
    ['../../LICENSE', 'LICENSE.txt'],
    // The other components' licences, shown by the licences page (`about.lic`, about.rs).
    ['../../THIRD_PARTY.md', 'THIRD_PARTY.md'],
    ['../../cores/SOURCES.md', 'cores/SOURCES.md'],
    ...shipped(lock)
      .filter(([, core]) => shipsOn(core, platform))
      .flatMap(([, core]) =>
        installedFiles(core, platform).map(f => [
          `../../${f.path}`,
          f.path.startsWith(`${noticesDir(platform)}/`)
            ? `cores/notices/${path.posix.basename(f.path)}`
            : f.path,
        ]),
      ),
  ])
  return {
    build: { beforeBundleCommand: `node ../scripts/cores.mjs verify --platform ${platform} --package` },
    bundle: { active: true, targets: PACKAGE_TARGETS[platform], resources },
  }
}

/**
 * The licence texts of an Android APK (Trello #322): what the platform library's Gradle build
 * (`emudomeLicences`) copies byte for byte into the APK's assets, and `about.rs` reads there under the
 * same paths a desktop package gives them (`LICENSE.txt`, `THIRD_PARTY.md`, `cores/notices/<file>`).
 * `from` is relative to the repo root; an entry with `sha256` is checked by Gradle first;
 * `debug_only` (a `ship_debug` entry of a shipped core) goes into a debug APK only, as its library does.
 * Only the cores `ship` ships: the same rule as the jniLibs the build packages.
 */
const androidAssets = lock => {
  const perCore = shipped(lock).flatMap(([, core]) =>
    Object.entries(core.builds)
      .filter(([platform]) => platform.startsWith('android-'))
      .flatMap(([platform, build]) =>
        installedFiles(core, platform)
          .filter(f => f.path.startsWith(`${noticesDir(platform)}/`))
          .map(f => ({
            from: f.path,
            into: `cores/notices/${path.posix.basename(f.path)}`,
            sha256: f.sha256,
            ...(build.ship_debug === true ? { debug_only: true } : {}),
          })),
      ),
  )
  const entries = [
    { from: 'LICENSE', into: 'LICENSE.txt' },
    { from: 'THIRD_PARTY.md', into: 'THIRD_PARTY.md' },
    { from: 'cores/SOURCES.md', into: 'cores/SOURCES.md' },
    ...perCore,
  ]
  return entries.filter((e, i) => entries.findIndex(o => o.into === e.into) === i)
}

const androidAssetsText = lock =>
  `${JSON.stringify(
    {
      $comment:
        'Generated from cores.lock by `node scripts/cores.mjs generate`. Do not edit by hand. The licence texts' +
        " packaged as the Android APK's assets by emudomeLicences (build.gradle.kts).",
      assets: androidAssets(lock),
    },
    null,
    2,
  )}\n`

const derivedFiles = lock => [
  { file: SOURCES, text: sourcesMarkdown(lock) },
  { file: ANDROID_ASSETS, text: androidAssetsText(lock) },
  ...DESKTOP.map(platform => ({
    file: path.join(PACKAGE_DIR, `${platform}.json`),
    text: `${JSON.stringify(packageConfig(lock, platform), null, 2)}\n`,
  })),
]

const runGenerate = lock => {
  derivedFiles(lock).forEach(d => writeAtomic(d.file, d.text))
  derivedFiles(lock).forEach(d => console.log(`wrote ${path.relative(ROOT, d.file)}`))
}

// --- check

const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null)

/**
 * Every disagreement between the lock and the files that must follow it. `forbidden` finds the
 * bytes core-forbidden.mjs lists in an installed library (the self-test hands in its own).
 */
const checkProblems = (lock, files, forbidden = forbiddenIn) => {
  const problems = lockProblems(lock)
  if (problems.length > 0) return problems.map(p => `cores.lock: ${p}`)
  const stale = derivedFiles(lock)
    .filter(d => files.read(d.file) !== d.text)
    .map(d => `${path.relative(ROOT, d.file)} is not what cores.lock gives: run node scripts/cores.mjs generate`)
  const tauri = JSON.parse(files.read(TAURI_CONF) ?? '{}')
  const ownResources = tauri.bundle?.resources
    ? ['tauri.conf.json lists bundle.resources: the cores go only through app/src-tauri/package/<platform>.json']
    : []
  const gradle = (files.read(GRADLE) ?? '').includes('cores.lock')
    ? []
    : ['build.gradle.kts does not read cores.lock: the APK would take whatever is in cores/android']
  // The licence texts of an APK (Trello #322): the Gradle build copies the generated list (the stale-file
  // rule above holds it equal to what cores.lock gives), and the files it names that live in the
  // repository (not installed by a fetch) are there.
  const gradleLicences = (files.read(GRADLE) ?? '').includes('licence-assets.json')
    ? []
    : ['build.gradle.kts does not read licence-assets.json: the APK would carry no licence texts, or ones cores.lock does not list']
  const licenceSources = ['LICENSE', 'THIRD_PARTY.md', 'cores/SOURCES.md']
    .filter(file => files.read(abs(file)) === null)
    .map(file => `${file} is missing: it is packaged as a licence text (the Android assets and the desktop bundle lists)`)
  const appGradle = files.read(APP_GRADLE)
  const androidProject =
    appGradle === null
      ? [
          'app/src-tauri/gen/android/app/build.gradle.kts is missing: the Android project is versioned' +
            ' (generated once with `pnpm tauri android init`, then kept in the repo)',
        ]
      : /\bjniLibs\s*\.\s*(srcDirs?|setSrcDirs)\b|cores\/android/.test(appGradle)
        ? [
            'app/src-tauri/gen/android/app/build.gradle.kts adds a jniLibs folder: the cores reach the APK only' +
              ' through crates/emudome-platform/android/build.gradle.kts (cores.lock, sha256-checked)',
          ]
        : []
  const thirdParty = files.read(THIRD_PARTY) ?? ''
  const undocumented = Object.entries(lock.cores)
    .filter(([, core]) => !thirdParty.includes(core.source.commit))
    .map(([id, core]) => `THIRD_PARTY.md does not name ${id}'s commit ${core.source.commit}`)
  const noScript = Object.entries(lock.cores)
    .flatMap(([id, core]) => (core.build?.scripts ?? []).map(script => [id, script]))
    .filter(([, script]) => files.read(abs(script)) === null)
    .map(([id, script]) => `${id}: its build script ${script} (cores.lock build.scripts) does not exist`)
  // A `ship_debug` build is for development builds only: the bundle list of a desktop package never
  // names its files (the lists are derived from `ship` cores; this reads the files as they are on disk).
  const inPackage = DESKTOP.flatMap(platform => {
    const listed = Object.values(JSON.parse(files.read(path.join(PACKAGE_DIR, `${platform}.json`)) ?? '{}').bundle?.resources ?? {})
    return Object.entries(lock.cores).flatMap(([id, core]) =>
      Object.entries(core.builds)
        .filter(([, b]) => b.ship_debug === true)
        .flatMap(([p]) => installedFiles(core, p))
        .filter(f => listed.some(r => r === f.path || r === `cores/notices/${path.posix.basename(f.path)}`))
        .map(f => `${id}: ${f.path} is ship_debug (development builds only) but ${platform}'s bundle list packages it`),
    )
  })
  // EmuDome's patches and the notices kept in the repository, as cores.lock pins them.
  const repoFiles = Object.entries(lock.cores).flatMap(([id, core]) => [
    ...(core.build?.patches ?? []).map(p => [id, p.file, p.sha256]),
    ...(core.source?.clean?.patches ?? []).map(p => [id, p.file, p.sha256]),
    ...Object.values(core.builds).flatMap(b => b.notices.filter(n => n.repo !== undefined).map(n => [id, n.repo, n.sha256])),
  ])
  const repoMismatch = repoFiles
    .filter(([, file, expected]) => {
      const bytes = files.bytes(abs(file))
      return bytes === null || sha256(bytes) !== expected
    })
    .map(([id, file]) => `${id}: ${file} is missing or does not match its sha256 in cores.lock`)
  // Licence rule 4: an installed library (when cores/ holds one) never carries the key or
  // certificate bytes core-forbidden.mjs lists.
  const carrying = Object.entries(lock.cores).flatMap(([id, core]) =>
    Object.keys(core.builds).flatMap(platform => {
      const library = installedFiles(core, platform)[0].path
      const bytes = files.bytes(abs(library))
      return bytes === null ? [] : forbidden(id, bytes).map(f => `${library} holds ${f.what}: delete it`)
    }),
  )
  return [
    ...stale,
    ...ownResources,
    ...gradle,
    ...gradleLicences,
    ...licenceSources,
    ...androidProject,
    ...undocumented,
    ...inPackage,
    ...noScript,
    ...repoMismatch,
    ...carrying,
  ]
}

const bytesOf = file => (fs.existsSync(file) ? fs.readFileSync(file) : null)
const disk = { read, bytes: bytesOf }

/** Each rule, fed a broken copy of the real inputs, must report something. */
const selfTest = lock => {
  const override = (file, text) => ({
    read: f => (f === file ? text : read(f)),
    bytes: f => (f === file ? (text === null ? null : Buffer.from(text)) : bytesOf(f)),
  })
  // `change` gets the first core, or with `which` the first core one of whose builds passes it.
  const mutated = (change, which = () => true) => {
    const copy = JSON.parse(JSON.stringify(lock))
    const core = Object.values(copy.cores).find(c => Object.values(c.builds).some(b => which(b)))
    if (!core) fail('self-test: cores.lock has no core this case can break')
    change(core, Object.values(core.builds).find(which))
    return copy
  }
  const isBuilt = build => build.built !== undefined
  const isDownloaded = build => !isBuilt(build)
  const patched = Object.values(lock.cores).flatMap(c => [...(c.build?.patches ?? []), ...(c.source?.clean?.patches ?? [])])[0]
  // `change` gets the first core that has a cleaned source (`source.clean`).
  const mutatedClean = change => {
    const copy = JSON.parse(JSON.stringify(lock))
    const core = Object.values(copy.cores).find(c => c.source?.clean !== undefined)
    if (!core) fail('self-test: cores.lock has no cleaned source this case can break')
    change(core)
    return copy
  }
  const repoNotice = Object.values(lock.cores)
    .flatMap(c => Object.values(c.builds).flatMap(b => b.notices))
    .find(n => n.repo !== undefined)
  // An installed library holding a listed array: random bytes stand in for the key material (never
  // in the repo), fingerprinted as core-forbidden.mjs does, inside a stand-in for the first library.
  const forbiddenCase = (() => {
    const [id, core] = Object.entries(lock.cores)[0] ?? []
    if (!core) return null
    const secret = Buffer.from(Array.from({ length: WINDOW * 3 }, (_, i) => (i * 131 + 7) % 251))
    const entry = { what: 'a stand-in array', windows: [fingerprint(secret, 0)] }
    const library = abs(installedFiles(core, Object.keys(core.builds)[0])[0].path)
    const files = {
      read,
      bytes: f => (f === library ? Buffer.concat([Buffer.alloc(100), secret, Buffer.alloc(100)]) : bytesOf(f)),
    }
    return ['an installed library holding forbidden bytes', lock, files, (cid, bytes) => (cid === id ? scan(bytes, [entry]) : [])]
  })()
  const newCommit = 'f'.repeat(40)
  const cases = [
    ['malformed lock', mutated(core => (core.source.commit = 'abc')), disk],
    [
      'commit changed, derived files not regenerated',
      mutated(core => {
        core.source.commit = newCommit
        core.license.url += newCommit
        // Kept valid, so that only the stale derived files can catch this case.
        Object.values(core.builds)
          .filter(b => b.built?.release !== undefined)
          .forEach(b => (b.built.release = b.built.release.replace(/-[0-9a-f]{7}\/$/, `-${newCommit.slice(0, 7)}/`)))
      }),
      disk,
    ],
    ['a hand-edited bundle list', lock, override(path.join(PACKAGE_DIR, 'windows-x86_64.json'), '{}\n')],
    ['resources back in tauri.conf.json', lock, override(TAURI_CONF, '{"bundle":{"resources":["../../cores/"]}}')],
    ['Gradle not reading the lock', lock, override(GRADLE, 'jniLibs.srcDir("../../../cores/android")')],
    ['the Android project missing', lock, override(APP_GRADLE, null)],
    ['a hand-edited Android licence list', lock, override(ANDROID_ASSETS, '{}\n')],
    [
      // A core leaving the shipped ones must leave the APK's licence list too (stale-file rule).
      'a core no longer shipped, the Android licence list not regenerated',
      mutated(core => (core.ship = false), build => build.library?.file.startsWith('lib')),
      disk,
    ],
    [
      'Gradle not packaging the licence list',
      lock,
      override(GRADLE, read(GRADLE).replaceAll('licence-assets.json', 'licences.json')),
    ],
    ['THIRD_PARTY.md missing (a licence text of every package)', lock, override(THIRD_PARTY, null)],
    [
      'the Android app adding its own jniLibs',
      lock,
      override(APP_GRADLE, `${read(APP_GRADLE)}\nandroid.sourceSets["main"].jniLibs.srcDir("libs")\n`),
    ],
    ['THIRD_PARTY.md without the commits', lock, override(THIRD_PARTY, '# Third-party components\n')],
    [
      'a latest/ URL marked stable',
      mutated((core, build) => {
        build.url = 'https://example.org/latest/core.zip'
        build.url_stable = true
      }, isDownloaded),
      disk,
    ],
    ['a built core without its source archive', mutated(core => delete core.source.archive, isBuilt), disk],
    ['a built core without its CMake options', mutated(core => delete core.build.cmake, isBuilt), disk],
    [
      'a built entry also naming a download',
      mutated((core, build) => {
        build.url = 'https://example.org/core.zip'
        build.sha256 = '0'.repeat(64)
      }, isBuilt),
      disk,
    ],
    ['a built entry without its toolchain', mutated((core, build) => delete build.built.toolchain, isBuilt), disk],
    [
      "a built entry pointing at another commit's release",
      mutated(
        (core, build) => (build.built.release = `${EMUDOME_REPO}/releases/download/cores-mgba-0000000/`),
        isBuilt,
      ),
      disk,
    ],
    [
      'a built core dependency pinned to no commit',
      mutated(core => (core.build.dependencies = [{ name: 'dep', repo: 'https://github.com/a/b' }]), isBuilt),
      disk,
    ],
    [
      // A desktop ship_debug core (Azahar) listed in the Windows bundle by hand: the stale-file rule
      // catches it too, so the file is made equal to what the lock gives plus the library.
      'a ship_debug library in a desktop bundle list',
      lock,
      (() => {
        const [id, core] = Object.entries(lock.cores).find(([, c]) => c.builds['windows-x86_64']?.ship_debug === true) ?? []
        const file = path.join(PACKAGE_DIR, 'windows-x86_64.json')
        if (!core) return disk
        const config = JSON.parse(read(file))
        config.bundle.resources[`../../${installedFiles(core, 'windows-x86_64')[0].path}`] = `${id}.dll`
        return override(file, `${JSON.stringify(config, null, 2)}\n`)
      })(),
    ],
    [
      // ship_debug narrows a shipped core's entry: on a core that does not ship it means nothing.
      'ship_debug on a core that is not shipped',
      mutated(core => {
        core.ship = false
        core.builds[Object.keys(core.builds)[0]].ship_debug = true
      }, build => build.built !== undefined),
      disk,
    ],
    [
      // A debug-only entry is out of a release: the Windows bundle list (derived from the lock) names
      // no ship_debug library, so a lock that dropped the flag no longer matches the committed one.
      'ship_debug dropped from a development-only entry',
      mutated(core => {
        delete core.builds['windows-x86_64'].ship_debug
      }, build => build.ship_debug === true && build.library?.file.endsWith('.dll')),
      disk,
    ],
    [
      'a patch outside patches/',
      mutated(core => (core.build.patches = [{ file: 'src/fix.patch', sha256: '0'.repeat(64) }]), isBuilt),
      disk,
    ],
    [
      'a cleaned source whose patches are also applied by the build',
      mutatedClean(core => (core.build.patches = JSON.parse(JSON.stringify(core.source.clean.patches)))),
      disk,
    ],
    ['a cleaned source without its tar sha256', mutatedClean(core => delete core.source.clean.tar_sha256), disk],
    ['a cleaned source removing nothing', mutatedClean(core => (core.source.clean.remove = [])), disk],
    [
      'a cleaned source whose archive is not its tarball',
      mutatedClean(core => (core.source.archive = core.source.clean.from)),
      disk,
    ],
    ['a links value other than skip', mutated(core => (core.build.links = 'follow'), isBuilt), disk],
    [
      'a source_date_epoch that is not a time in seconds',
      mutated(core => (core.build.source_date_epoch = '2026-10-08'), isBuilt),
      disk,
    ],
    ...(patched ? [['a patch changed after it was pinned', lock, override(abs(patched.file), 'changed\n')]] : []),
    ...(repoNotice
      ? [['a repo notice changed after it was pinned', lock, override(abs(repoNotice.repo), 'changed\n')]]
      : []),
    ...(forbiddenCase ? [forbiddenCase] : []),
    [
      'a built core whose build script is missing',
      mutated(core => (core.build.scripts = ['scripts/no-such-build-script.ps1']), isBuilt),
      disk,
    ],
  ]
  const silent = cases
    .filter(([, l, files, forbidden]) => checkProblems(l, files, forbidden).length === 0)
    .map(([name]) => name)
  if (silent.length > 0) fail(`self-test: these cases were not caught:\n  ${silent.join('\n  ')}`)
  console.log(`self-test: all ${cases.length} broken inputs caught`)
}

const runCheck = (lock, options) => {
  if (options.selfTest) selfTest(lock)
  const problems = checkProblems(lock, disk)
  if (problems.length > 0) fail(`cores check:\n  ${problems.join('\n  ')}`)
  console.log(
    'cores.lock, the bundle lists, cores/SOURCES.md, Gradle, the Android project, THIRD_PARTY.md' +
      ', the build scripts, the patches and the installed libraries agree.',
  )
}

// --- Entry point

const parseArgs = argv =>
  argv.reduce(
    (acc, arg, i) => {
      if (acc.skip) return { ...acc, skip: false }
      const value = argv[i + 1]
      if (arg === '--platform') return { ...acc, platform: value, skip: true }
      if (arg === '--cores') return { ...acc, cores: value, skip: true }
      if (arg === '--lock') return { ...acc, lock: value, skip: true }
      if (arg === '--work-dir') return { ...acc, workDir: value, skip: true }
      if (arg === '--jobs') {
        const jobs = Number(value)
        if (!Number.isInteger(jobs) || jobs < 1) fail(`--jobs takes a whole number, not ${value}`)
        return { ...acc, jobs, skip: true }
      }
      if (arg === '--package') return { ...acc, package: true }
      if (arg === '--build') return { ...acc, build: true }
      if (arg === '--self-test') return { ...acc, selfTest: true }
      if (!acc.command) return { ...acc, command: arg }
      return fail(`unknown argument ${arg}`)
    },
    { skip: false },
  )

const main = async () => {
  const options = parseArgs(process.argv.slice(2))
  if (options.platform !== undefined && !PLATFORMS.includes(options.platform)) {
    fail(`unknown platform ${options.platform} (${PLATFORMS.join(', ')})`)
  }
  const lock = readLock(options.lock ? path.resolve(options.lock) : LOCK)
  const commands = {
    fetch: () => runFetch(lock, options),
    build: () => runBuild(lock, options),
    verify: () => runVerify(lock, options),
    generate: () => runGenerate(lock),
    check: () => runCheck(lock, options),
  }
  const command =
    commands[options.command] ?? fail('usage: node scripts/cores.mjs fetch|build|verify|generate|check')
  await command()
}

main().catch(error => {
  if (!(error instanceof Failure)) throw error
  console.error(error.message)
  process.exitCode = 1
})
