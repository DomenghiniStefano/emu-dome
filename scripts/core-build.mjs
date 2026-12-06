// Builds a libretro core from its pinned source, for the cores EmuDome builds itself instead of
// downloading a binary (cores.lock: `source.archive` + `build`, and `built` on a platform's entry;
// today mGBA, Trello #88, and melonDS DS and Azahar for Android). Used by scripts/cores.mjs: its `build`
// command (behind scripts/build-mgba.ps1 / .sh, build-melondsds.ps1 / .sh and build-azahar.ps1 / .sh) and
// `fetch`, when a built
// core's files are not in place and cannot be downloaded from EmuDome's release of the build
// (`built.release`), or with --build.
//
// Steps, every one checked:
//   1. the source archive of the pinned commit, downloaded once into the work folder, sha256-checked
//      against cores.lock (`source.archive_sha256`) before anything reads it. With `source.clean` (Azahar,
//      Trello #268) it is EmuDome's cleaned tarball (the official one with the patches applied and the keys,
//      ClCertA and LibreSSL taken out, scripts/azahar-source.mjs), from EmuDome's release; when that cannot
//      be downloaded the same tar is made here from the official tarball, and either way its tar's sha256
//      (`source.clean.tar_sha256`) must match and every file of it is scanned for scripts/core-forbidden.mjs's
//      bytes (also as `0x..` arrays). The patches are then already in it: `build.patches` is empty;
//   2. extracted by this file (no tool from the archive runs, only the core's own CMake build); a
//      .tar.xz (Azahar's unified source tarball) is decompressed with xz first (XZ, `xz` on PATH, or
//      Git for Windows' own). `build.links: "skip"`: the archive's symbolic links are not created
//      (Azahar's tarball has a few in test folders nothing builds). `build.patches`: EmuDome's
//      patches (patches/, each sha256-checked against cores.lock) applied in order with git apply;
//   3. `build.git_depth`: the commit's history fetched with git to that depth, so the core reports
//      the same version string as the libretro buildbot's build of the same commit (mGBA computes it
//      from `git describe` / `git rev-list --count` at build time; the buildbot clones 50 deep). The
//      fetched commit must be the pinned one and the extracted tree must equal it (`git status` clean);
//   4. `build.dependencies`: what the core's CMake would git-clone at configure time (FetchContent;
//      melonDS DS: cmake/FetchDependencies.cmake), each pinned to a commit and its source archive,
//      downloaded and sha256-checked like the core's, extracted where FetchContent puts its own
//      checkout (<build>/_deps/<name in lowercase>-src: melonDS DS's CMake reads modules from
//      there), and handed to CMake with FETCHCONTENT_SOURCE_DIR_<NAME> and
//      FETCHCONTENT_FULLY_DISCONNECTED=ON: CMake downloads nothing, and a dependency missing from
//      the lock fails the configure instead of being cloned. Their symbolic links are skipped
//      (libslirp's fuzzing corpus has some; nothing built reads them);
//   5. CMake with `build.cmake`, then the platform entry's own `cmake`, plus the platform's toolchain
//      (below), `--parallel <jobs>` (default 2);
//      `build.source_date_epoch` (the pinned commit's time, seconds since 1970) is handed to both as
//      SOURCE_DATE_EPOCH, the time CMake's string(TIMESTAMP) and the compiler's __DATE__ / __TIME__
//      give (Azahar writes its configure time into scm_rev.cpp as its build date), so the bytes do not
//      depend on when the build ran;
//   6. the library (`build.output` + the platform's extension, found anywhere in the build tree)
//      copied to <work>/<platform>/out/ (stripped on Linux and Android) and scanned for the bytes
//      scripts/core-forbidden.mjs lists (licence rule 4: a hit refuses it whatever its sha256), its
//      sha256 compared with cores.lock; only a match is installed into cores/ (temp file + rename), with the licence and
//      the entry's `notices` (licences of code the core compiles in), each checked against its
//      sha256: `member` is a path in the source archive, `output` a file the core's own build
//      writes in its build folder (melonDS DS: melondsds-LICENSE.txt, every bundled licence), `repo` a
//      file kept in this repository (Azahar: patches/azahar/azahar-bundled-LICENSES.txt). Then
//      the source and build trees are removed (the archives and out/ stay); after a failure they stay.
//
// Toolchains (the one used is printed, and cores.lock records the one the pinned sha256 came from in
// `built.toolchain`: another one builds the same source but almost surely other bytes, so the
// install is refused and the built file left in out/ for a deliberate re-pin):
//   windows-x86_64     clang-cl of the Android NDK (why: at `toolchain` below) with the headers,
//                      libraries and link.exe of Visual Studio (Build Tools) 2022 (vswhere,
//                      vcvars64.bat) and the Windows SDK, Ninja; static CRT (no VC++ redistributable
//                      needed), /Brepro (no time stamps). CMake: CMAKE, else `cmake` on PATH, else
//                      the one inside Visual Studio (with its Ninja). `built.compiler: "msvc"`:
//                      Microsoft's cl.exe of the same Build Tools instead of clang-cl (Azahar: the
//                      MSVC STL refuses the NDK's clang 18), the source and build folders trimmed
//                      from __FILE__ with /d1trimfile.
//   android-<abi>      the NDK (NDK_HOME / ANDROID_NDK_HOME / ANDROID_NDK_ROOT, else
//                      <sdk>/ndk/<the version cores.lock names>, else the newest there), API 26 (the
//                      app's minSdk), Ninja; CMake and Ninja: CMAKE, else <sdk>/cmake/<newest>/bin,
//                      else PATH. -g0 and -ffile-prefix-map (C, C++ and assembly) keep the
//                      source and build folders out of the binary.
//   linux-x86_64       the system compiler with cmake and ninja (or make) on PATH, on Linux (WSL).
//                      Not built yet (Trello #92): cores.lock still pins the buildbot's Linux file.
//
// Work folder: --work-dir, else EMUDOME_CORE_BUILD_DIR, else <temp>/emudome-cb. Keep it short on
// Windows: MSBuild fails on paths over 260 characters.

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

import { forbiddenIn, forbiddenInSource } from './core-forbidden.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

export class BuildFailure extends Error {}
const fail = message => {
  throw new BuildFailure(message)
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

const ANDROID_API = 26

// --- Running tools

/** Runs a program (no shell), output on this console; fails on a non-zero exit. */
const run = (program, args, options = {}) => {
  console.log(`> ${[program, ...args].join(' ')}`)
  const result = spawnSync(program, args, { stdio: 'inherit', ...options })
  if (result.error) fail(`${program}: ${result.error.message}`)
  if (result.status !== 0) fail(`${path.basename(program)} ${args[0] ?? ''} failed (exit ${result.status})`)
}

/** A program's standard output, trimmed; null when it cannot run or fails. */
const output = (program, args, options = {}) => {
  const result = spawnSync(program, args, { encoding: 'utf8', ...options })
  return result.error || result.status !== 0 ? null : result.stdout.trim()
}

const exe = name => (process.platform === 'win32' ? `${name}.exe` : name)

const isFile = file => {
  try {
    return fs.statSync(file).isFile()
  } catch {
    return false
  }
}

// --- The source archive (.tar.gz, or .tar.xz decompressed by xz), read here: nothing from the archive runs

const tarString = (block, start, length) => {
  const raw = block.subarray(start, start + length)
  const end = raw.indexOf(0)
  return raw.toString('utf8', 0, end < 0 ? raw.length : end)
}

const paxPath = body =>
  body
    .toString('utf8')
    .split('\n')
    .map(record => record.replace(/^\d+ /, ''))
    .find(record => record.startsWith('path='))
    ?.slice('path='.length)

const isXz = url => /\.tar\.xz$/.test(url)

/**
 * xz, to decompress a .tar.xz (Azahar's source tarball): XZ, else `xz` on PATH, else Git for
 * Windows' copy. It only decompresses; the tar is then read by `extractTar`.
 */
export const findXz = () => {
  const git = process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Git')
  const candidates = [
    process.env.XZ,
    'xz',
    git && path.join(git, 'mingw64', 'bin', 'xz.exe'),
    git && path.join(git, 'usr', 'bin', 'xz.exe'),
  ].filter(Boolean)
  return (
    candidates.find(c => output(c, ['--version']) !== null) ??
    fail(`xz not found (tried ${candidates.join(', ')}): set XZ to an xz program`)
  )
}

/** The plain tar of a source archive: gunzipped here, or decompressed by xz (into `scratch`). */
export const tarOf = (archive, url, scratch) => {
  if (!isXz(url)) return zlib.gunzipSync(archive)
  const xz = findXz()
  const tarFile = `${scratch}.tar`
  fs.writeFileSync(`${scratch}.tar.xz`, archive)
  const fd = fs.openSync(tarFile, 'w')
  try {
    const result = spawnSync(xz, ['-dc', `${scratch}.tar.xz`], { stdio: ['ignore', fd, 'inherit'] })
    if (result.error || result.status !== 0) fail(`xz could not decompress ${url}`)
  } finally {
    fs.closeSync(fd)
  }
  const tar = fs.readFileSync(tarFile)
  fs.rmSync(tarFile)
  fs.rmSync(`${scratch}.tar.xz`)
  return tar
}

/**
 * Extracts a tar into `into`, dropping the archive's top folder (GitHub's `<repo>-<commit>/`).
 * Only plain files and folders; a path that would leave `into` or any other entry kind fails, except
 * links with `skipLinks` (a dependency's archive, or a core whose `build.links` is `skip`): those are
 * skipped, never created, and counted.
 */
const extractTar = (tar, into, { skipLinks = false } = {}) => {
  let offset = 0
  let longPath
  let count = 0
  let skipped = 0
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every(b => b === 0)) break
    const size = parseInt(tarString(header, 124, 12).trim() || '0', 8)
    const type = String.fromCharCode(header[156] || 0x30)
    const body = tar.subarray(offset + 512, offset + 512 + size)
    offset += 512 + Math.ceil(size / 512) * 512
    if (type === 'g') continue
    if (type === 'x') {
      longPath = paxPath(body)
      continue
    }
    if (type === 'L') {
      longPath = tarString(body, 0, body.length)
      continue
    }
    const prefix = tarString(header, 345, 155)
    const name = longPath ?? (prefix ? `${prefix}/${tarString(header, 0, 100)}` : tarString(header, 0, 100))
    longPath = undefined
    const relative = name.split('/').slice(1).filter(Boolean)
    if (relative.length === 0) continue
    if (relative.some(part => part === '..' || part.includes(':') || part.includes('\\'))) {
      fail(`archive entry ${name} leaves the source folder`)
    }
    const target = path.join(into, ...relative)
    if (type === '5') {
      fs.mkdirSync(target, { recursive: true })
    } else if (type === '0' || type === '7') {
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, body)
      const mode = parseInt(tarString(header, 100, 8).trim() || '644', 8)
      if (process.platform !== 'win32') fs.chmodSync(target, mode & 0o111 ? 0o755 : 0o644)
      count += 1
    } else if (skipLinks && (type === '1' || type === '2')) {
      skipped += 1
    } else {
      fail(`archive entry ${name}: unsupported kind '${type}' (links are refused)`)
    }
  }
  if (count === 0) fail('the source archive holds no file')
  return { count, skipped }
}

/** A pinned source archive (`archive`, `archive_sha256`, `commit`), downloaded once into `dir`. */
export const downloadArchive = async (what, source, dir, name = source.commit) => {
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${name}${isXz(source.archive) ? '.tar.xz' : '.tar.gz'}`)
  if (isFile(file) && sha256(fs.readFileSync(file)) === source.archive_sha256) {
    console.log(`${what}: ${file} (cached, sha256 verified)`)
    return fs.readFileSync(file)
  }
  console.log(`${what}: downloading ${source.archive}`)
  const response = await fetch(source.archive, { headers: { 'User-Agent': 'emudome-build-cores' } })
  if (!response.ok) fail(`${source.archive}: HTTP ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  const actual = sha256(bytes)
  if (actual !== source.archive_sha256) {
    fail(`${what}: sha256 ${actual}, cores.lock says ${source.archive_sha256}; nothing was built`)
  }
  fs.writeFileSync(`${file}.part`, bytes)
  fs.renameSync(`${file}.part`, file)
  return bytes
}

// --- Version metadata (git), for the version string the core reports

const addGitHistory = (src, source, depth) => {
  const git = (...args) => run('git', ['-C', src, ...args])
  console.log(`git history: ${source.repo} at ${source.commit}, ${depth} deep (the version string)`)
  git('init', '--quiet')
  git('config', 'core.autocrlf', 'false')
  git('config', 'core.fileMode', 'false')
  git('fetch', '--quiet', '--no-tags', `--depth=${depth}`, source.repo, source.commit)
  const fetched = output('git', ['-C', src, 'rev-parse', 'FETCH_HEAD'])
  if (fetched !== source.commit) fail(`git fetched ${fetched}, cores.lock pins ${source.commit}`)
  git('update-ref', 'refs/heads/master', source.commit)
  git('symbolic-ref', 'HEAD', 'refs/heads/master')
  git('read-tree', 'HEAD')
  run('git', ['-C', src, 'update-index', '-q', '--refresh'], { stdio: 'ignore' })
  const status = output('git', ['-C', src, 'status', '--porcelain', '--untracked-files=all'])
  if (status === null) fail('git status failed in the source folder')
  if (status !== '') {
    fail(`the source archive is not the commit's tree:\n${status.split('\n').slice(0, 20).join('\n')}`)
  }
}

// --- Toolchains

const androidSdk = () =>
  [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    path.join(os.homedir(), 'Android', 'Sdk'),
  ].find(dir => dir && fs.existsSync(dir))

const newestVersionDir = dir => {
  if (!dir || !fs.existsSync(dir)) return null
  const versions = fs
    .readdirSync(dir)
    .filter(name => /^\d+(\.\d+)*$/.test(name))
    .sort((a, b) => {
      const pa = a.split('.').map(Number)
      const pb = b.split('.').map(Number)
      const i = pa.findIndex((n, k) => n !== (pb[k] ?? 0))
      return i < 0 ? pa.length - pb.length : pa[i] - (pb[i] ?? 0)
    })
  return versions.length > 0 ? path.join(dir, versions[versions.length - 1]) : null
}

const ndkVersion = ndk => {
  const properties = path.join(ndk, 'source.properties')
  if (!isFile(properties)) return null
  return /Pkg\.Revision\s*=\s*(\S+)/.exec(fs.readFileSync(properties, 'utf8'))?.[1] ?? null
}

const findNdk = pinned => {
  const fromEnv = [process.env.NDK_HOME, process.env.ANDROID_NDK_HOME, process.env.ANDROID_NDK_ROOT].find(
    dir => dir && ndkVersion(dir),
  )
  if (fromEnv) return fromEnv
  const sdk = androidSdk()
  const root = sdk && path.join(sdk, 'ndk')
  const exact = pinned && root && path.join(root, pinned)
  if (exact && ndkVersion(exact)) return exact
  return newestVersionDir(root) ?? fail('Android NDK not found: set NDK_HOME, or install one under <sdk>/ndk')
}

/** The NDK version a cores.lock toolchain description names («... Android NDK 27.1.12297006 ...»). */
const pinnedNdk = built => /NDK (\d+(?:\.\d+)*)/.exec(built.toolchain ?? '')?.[1]

const cmakeVersion = cmake => /cmake version (\S+)/.exec(output(cmake, ['--version']) ?? '')?.[1] ?? null

/** CMAKE, else the first of `candidates` that runs. */
const findCmake = candidates => {
  const all = [process.env.CMAKE, ...candidates].filter(Boolean)
  return all.find(c => cmakeVersion(c)) ?? fail(`CMake not found (tried ${all.join(', ')}): set CMAKE`)
}

const visualStudio = () => {
  const vswhere = path.join(
    process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)',
    'Microsoft Visual Studio',
    'Installer',
    'vswhere.exe',
  )
  const where = isFile(vswhere)
    ? output(vswhere, [
        '-latest',
        '-products',
        '*',
        '-version',
        '[17.0,18.0)',
        '-requires',
        'Microsoft.VisualStudio.Component.VC.Tools.x86.x64',
        '-property',
        'installationPath',
      ])
    : null
  if (!where) fail('Visual Studio 2022 (or its Build Tools) with the C++ tools not found (vswhere)')
  const tools = path.join(where, 'VC', 'Auxiliary', 'Build', 'Microsoft.VCToolsVersion.default.txt')
  const msvc = isFile(tools) ? fs.readFileSync(tools, 'utf8').trim() : 'unknown'
  return { where, msvc }
}

/** The environment of Visual Studio's x64 developer prompt (vcvars64.bat): INCLUDE, LIB, PATH. */
const vcvarsEnv = vs => {
  const bat = path.join(vs.where, 'VC', 'Auxiliary', 'Build', 'vcvars64.bat')
  if (!isFile(bat)) fail(`${bat} not found`)
  const result = spawnSync('cmd.exe', ['/d', '/s', '/c', `""${bat}" >nul && set"`], {
    encoding: 'utf8',
    windowsVerbatimArguments: true,
  })
  if (result.status !== 0) fail('vcvars64.bat failed')
  const env = Object.fromEntries(
    result.stdout
      .split(/\r?\n/)
      .map(line => /^([^=]+)=(.*)$/.exec(line))
      .filter(Boolean)
      .map(([, key, value]) => [key, value]),
  )
  if (!env.INCLUDE || !env.LIB) fail('vcvars64.bat gave no INCLUDE / LIB')
  return env
}

/**
 * What a platform's build needs: the CMake program, its configure arguments, the environment
 * (`baseEnv` replaces this process's when set), the toolchain description cores.lock records, where
 * the library lands and how it is stripped.
 */
const toolchain = (platform, built, dirs) => {
  if (platform === 'windows-x86_64') {
    // clang-cl, not cl: libretro/mgba writes a preprocessor directive inside a macro's arguments
    // (src/gba/dma.c, the mLOG of a starting DMA), which GCC and Clang accept and MSVC refuses with
    // either preprocessor. The libretro buildbot builds it with GCC (MinGW). clang-cl is taken from
    // the Android NDK (needed for the Android build anyway, cores.lock names its version); the
    // headers, libraries and linker are MSVC's and the Windows SDK's, so the DLL is an ordinary
    // MSVC-ABI DLL with the static CRT (no VC++ redistributable needed).
    // `built.compiler: "msvc"`: Microsoft's own cl.exe instead (Azahar: its C++ library needs the
    // MSVC STL of the Build Tools, 14.44 of which refuses a clang older than 19, and the NDK's is 18;
    // upstream builds its Windows application with MSVC too).
    if (process.platform !== 'win32') fail('windows-x86_64 is built on Windows')
    const vs = visualStudio()
    const vsCmake = path.join(vs.where, 'Common7', 'IDE', 'CommonExtensions', 'Microsoft', 'CMake')
    const cmake = findCmake(['cmake', path.join(vsCmake, 'CMake', 'bin', 'cmake.exe')])
    const besideCmake = path.join(path.dirname(cmake), 'ninja.exe')
    const ninja = [besideCmake, path.join(vsCmake, 'Ninja', 'ninja.exe')].find(isFile) ?? 'ninja'
    const vcEnv = vcvarsEnv(vs)
    const msvcBin = path.join(vcEnv.VCToolsInstallDir ?? '', 'bin', 'Hostx64', 'x64')
    const linker = path.join(msvcBin, 'link.exe')
    if (!isFile(linker)) fail(`MSVC's link.exe not found at ${linker}`)
    const sdk = (vcEnv.WindowsSDKVersion ?? 'unknown').replace(/\\$/, '')
    const common = [
      '-G',
      'Ninja',
      `-DCMAKE_MAKE_PROGRAM=${ninja}`,
      `-DCMAKE_LINKER=${linker}`,
      '-DCMAKE_BUILD_TYPE=Release',
      '-DCMAKE_POLICY_DEFAULT_CMP0091=NEW',
      '-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded',
    ]
    if (built.compiler === 'msvc') {
      const cl = path.join(msvcBin, 'cl.exe')
      if (!isFile(cl)) fail(`MSVC's cl.exe not found at ${cl}`)
      // The banner is on stderr, in the system's language («versione 19.44.35207 per x64»).
      const clVersion = /\b(\d+\.\d+\.\d+(?:\.\d+)?)\b[^\d\r\n]*x64/.exec(
        spawnSync(cl, [], { encoding: 'utf8', env: vcEnv }).stderr ?? '',
      )?.[1]
      // No folder of this machine in the binary: the source and build folders trimmed from __FILE__
      // (the assertions and the log's file names), the way -ffile-prefix-map does for the others.
      const trims = [dirs.src, dirs.build].map(dir => `/d1trimfile:${dir}\\`).join(' ')
      return {
        cmake,
        description:
          `MSVC cl ${clVersion ?? 'unknown'} (toolset ${vs.msvc}, Visual Studio 2022 Build Tools),` +
          ` Windows SDK ${sdk}, CMake ${cmakeVersion(cmake)}`,
        configure: [...common, `-DCMAKE_C_COMPILER=${cl}`, `-DCMAKE_CXX_COMPILER=${cl}`],
        baseEnv: vcEnv,
        // /Brepro: no time stamp in the DLL (the linker's; cl takes none of its own).
        env: { CFLAGS: trims, CXXFLAGS: trims, LDFLAGS: '/Brepro' },
        extension: '.dll',
        strip: null,
      }
    }
    const ndk = findNdk(pinnedNdk(built))
    const clangCl = path.join(ndk, 'toolchains', 'llvm', 'prebuilt', 'windows-x86_64', 'bin', 'clang-cl.exe')
    if (!isFile(clangCl)) fail(`${clangCl} not found`)
    const clangVersion = /clang version (\S+)/.exec(output(clangCl, ['--version']) ?? '')?.[1] ?? 'unknown'
    return {
      cmake,
      description:
        `clang-cl ${clangVersion} (Android NDK ${ndkVersion(ndk)}), MSVC ${vs.msvc} libraries and linker,` +
        ` Windows SDK ${sdk}, CMake ${cmakeVersion(cmake)}`,
      configure: [...common, `-DCMAKE_C_COMPILER=${clangCl}`, `-DCMAKE_CXX_COMPILER=${clangCl}`],
      baseEnv: vcEnv,
      // /Brepro: no time stamps in the objects and the DLL, so the same toolchain gives the same bytes.
      env: { CFLAGS: '/Brepro', CXXFLAGS: '/Brepro', LDFLAGS: '/Brepro' },
      extension: '.dll',
      strip: null,
    }
  }
  // No folder of this machine in the binary, so the bytes do not depend on where the build ran:
  // -g0 (the NDK's toolchain file adds -g; the debug info is stripped anyway, but it feeds the build
  // id the linker writes, and it names the NDK's and the work folder's paths), and the source and
  // build folders mapped to `.` for anything else (both slash forms: Windows paths reach the
  // compiler either way). Passed as CMAKE_<LANG>_FLAGS (C, C++ and assembly: melonDS DS is C++ with
  // some assembly): the NDK's toolchain file ignores CFLAGS.
  const reproducible = [
    '-g0',
    ...[dirs.src, dirs.build]
      .flatMap(dir => [...new Set([dir, dir.replaceAll('\\', '/')])])
      .map(dir => `-ffile-prefix-map=${dir}=.`),
  ].join(' ')
  if (platform.startsWith('android-')) {
    const abi = platform.slice('android-'.length)
    const ndk = findNdk(pinnedNdk(built))
    const sdkCmake = newestVersionDir(androidSdk() && path.join(androidSdk(), 'cmake'))
    const cmake = findCmake([sdkCmake && path.join(sdkCmake, 'bin', exe('cmake')), 'cmake'].filter(Boolean))
    const ninja =
      [path.dirname(cmake), sdkCmake && path.join(sdkCmake, 'bin')]
        .filter(Boolean)
        .map(dir => path.join(dir, exe('ninja')))
        .find(isFile) ?? 'ninja'
    const host = { win32: 'windows-x86_64', linux: 'linux-x86_64', darwin: 'darwin-x86_64' }[process.platform]
    const llvmStrip = path.join(ndk, 'toolchains', 'llvm', 'prebuilt', host ?? '', 'bin', exe('llvm-strip'))
    return {
      cmake,
      description: `Android NDK ${ndkVersion(ndk)}, API ${ANDROID_API}, CMake ${cmakeVersion(cmake)}`,
      configure: [
        '-G',
        'Ninja',
        `-DCMAKE_MAKE_PROGRAM=${ninja}`,
        `-DCMAKE_TOOLCHAIN_FILE=${path.join(ndk, 'build', 'cmake', 'android.toolchain.cmake')}`,
        `-DANDROID_ABI=${abi}`,
        `-DANDROID_PLATFORM=android-${ANDROID_API}`,
        // 16 KB-aligned segments: Google Play requires them for apps targeting Android 15+ (the
        // app targets SDK 37); NDK r27's switch, still loading on 4 KB-page devices.
        '-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON',
        '-DCMAKE_BUILD_TYPE=Release',
        ...['C', 'CXX', 'ASM'].map(lang => `-DCMAKE_${lang}_FLAGS=${reproducible}`),
      ],
      env: {},
      extension: '.so',
      strip: file => run(llvmStrip, ['--strip-unneeded', file]),
    }
  }
  if (platform === 'linux-x86_64') {
    if (process.platform !== 'linux') fail('linux-x86_64 is built on Linux (or WSL)')
    const cmake = findCmake(['cmake'])
    const compiler = (output('cc', ['--version']) ?? 'cc unknown').split('\n')[0]
    return {
      cmake,
      description: `${compiler}, CMake ${cmakeVersion(cmake)}`,
      configure: [
        '-G',
        output('ninja', ['--version']) ? 'Ninja' : 'Unix Makefiles',
        '-DCMAKE_BUILD_TYPE=Release',
        ...['C', 'CXX', 'ASM'].map(lang => `-DCMAKE_${lang}_FLAGS=${reproducible}`),
      ],
      env: {},
      extension: '.so',
      strip: file => run('strip', ['--strip-unneeded', file]),
    }
  }
  return fail(`no toolchain for ${platform}`)
}

// --- Dependencies the core's CMake would fetch (FetchContent), pinned

/** Every file named `name` under `dir`. */
const findFiles = (dir, name) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name === name)
    .map(entry => path.join(entry.parentPath ?? entry.path, entry.name))

/**
 * Downloads each pinned dependency (sha256-checked), extracts it where FetchContent would have
 * cloned it, and returns the CMake arguments that make the configure use these trees and fetch
 * nothing. The archives are cached in <work>/deps/.
 */
const placeDependencies = async (dependencies, work, buildDir) => {
  if (dependencies.length === 0) return []
  const args = ['-DFETCHCONTENT_FULLY_DISCONNECTED=ON']
  for (const dep of dependencies) {
    const archive = await downloadArchive(`dependency ${dep.name}`, dep, path.join(work, 'deps'))
    const into = path.join(buildDir, '_deps', `${dep.name.toLowerCase()}-src`)
    fs.mkdirSync(into, { recursive: true })
    const tar = tarOf(archive, dep.archive, path.join(work, 'deps', `${dep.commit}-x`))
    const { count, skipped } = extractTar(tar, into, { skipLinks: true })
    console.log(
      `dependency ${dep.name} ${dep.commit}: ${count} files into ${into}` +
        (skipped > 0 ? ` (${skipped} symbolic links skipped)` : ''),
    )
    args.push(`-DFETCHCONTENT_SOURCE_DIR_${dep.name.toUpperCase()}=${into.replaceAll('\\', '/')}`)
  }
  return args
}

// --- EmuDome's patches to a core (`build.patches`), kept in the repository and named in cores.lock

/**
 * Applies each patch (a unified diff, paths relative to the source root with a/ b/ prefixes) to the
 * extracted source with `git apply`, in order, after checking its sha256 against cores.lock. A patch
 * that does not apply cleanly fails the build.
 */
export const applyPatches = (patches, src) => {
  for (const p of patches) {
    const file = path.join(ROOT, ...p.file.split('/'))
    if (!isFile(file)) fail(`patch ${p.file} (cores.lock build.patches) does not exist`)
    const actual = sha256(fs.readFileSync(file))
    if (actual !== p.sha256) fail(`patch ${p.file}: sha256 ${actual}, cores.lock says ${p.sha256}`)
    // autocrlf off: the patched files keep the archive's LF endings on every host.
    run('git', ['-c', 'core.autocrlf=false', 'apply', '-p1', '--verbose', file], {
      cwd: src,
      env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(src) },
    })
  }
}

// --- The source's plain tar

/**
 * The plain tar of the core's source. Without `source.clean` it is the pinned archive's. With it
 * (Azahar, Trello #268) the archive is EmuDome's cleaned tarball (the official one with the patches
 * applied and the keys and LibreSSL removed, scripts/azahar-source.mjs): downloaded from where
 * cores.lock says, and when that cannot be had made here from the official tarball, the same bytes
 * (the tar's sha256 is pinned). Either way the files are scanned for the bytes core-forbidden.mjs
 * lists first.
 */
const sourceTar = async (id, core, work) => {
  const clean = core.source.clean
  if (!clean) {
    const archive = await downloadArchive('source archive', core.source, work)
    return tarOf(archive, core.source.archive, path.join(work, `${core.source.commit}-x`))
  }
  const { cleanSource, forbiddenInEntries, readTar } = await import('./azahar-source.mjs')
  let tar
  try {
    const archive = await downloadArchive('source archive (cleaned)', core.source, work)
    tar = tarOf(archive, core.source.archive, path.join(work, `${core.source.commit}-x`))
  } catch (error) {
    if (!(error instanceof BuildFailure)) throw error
    console.warn(`warning: ${error.message}; making the cleaned source from the official tarball (azahar-source.mjs)`)
    tar = (await cleanSource({ id, core, work })).tar
  }
  const actual = sha256(tar)
  if (actual !== clean.tar_sha256) {
    fail(`${id}: the cleaned source's tar has sha256 ${actual}, cores.lock says ${clean.tar_sha256}; nothing was built`)
  }
  const hits = forbiddenInEntries(readTar(tar), (name, bytes) => forbiddenInSource(id, name, bytes))
  if (hits.length > 0) fail(`${id}: the source holds ${hits.map(h => `${h.what} in ${h.path}`).join('; ')}. Nothing was built.`)
  console.log(`${id}: the source's tar is the pinned one, none of the forbidden bytes in any file`)
  return tar
}

// --- The build

const defaultWorkDir = () => process.env.EMUDOME_CORE_BUILD_DIR || path.join(os.tmpdir(), 'emudome-cb')

/**
 * Builds core `id` for `platform` and calls `install(library, licence, notices)` with the bytes to
 * install, only when the library's sha256 is the one cores.lock pins (else it fails). Returns the
 * built file, its sha256 and the toolchain used.
 */
export const buildCore = async ({ id, core, platform, workDir, jobs = 2, install }) => {
  const build = core.builds[platform]
  if (!build?.built) fail(`${id}: cores.lock does not build ${platform} from source`)
  const work = path.resolve(workDir || defaultWorkDir(), id)
  const dirs = {
    src: path.join(work, platform, 's'),
    build: path.join(work, platform, 'b'),
    out: path.join(work, platform, 'out'),
  }
  const tools = toolchain(platform, build.built, dirs)
  console.log(`${id} (${platform}): building ${core.source.commit} with ${tools.description}`)
  if (tools.description !== build.built.toolchain) {
    console.warn(
      `warning: cores.lock's sha256 comes from "${build.built.toolchain}"; another toolchain gives` +
        ' other bytes, and then nothing is installed (the built file stays in the work folder).',
    )
  }

  const tar = await sourceTar(id, core, work)
  fs.rmSync(path.join(work, platform), { recursive: true, force: true })
  fs.mkdirSync(dirs.src, { recursive: true })
  const extracted = extractTar(tar, dirs.src, { skipLinks: core.build.links === 'skip' })
  console.log(
    `extracted ${extracted.count} files into ${dirs.src}` +
      (extracted.skipped > 0 ? ` (${extracted.skipped} symbolic links skipped)` : ''),
  )
  if (core.build.git_depth) addGitHistory(dirs.src, core.source, core.build.git_depth)
  applyPatches(core.build.patches ?? [], dirs.src)
  const dependencies = await placeDependencies(core.build.dependencies ?? [], work, dirs.build)

  const env = {
    ...(tools.baseEnv ?? process.env),
    ...tools.env,
    // git (run by the core's CMake for its version) never climbs above the source folder.
    GIT_CEILING_DIRECTORIES: path.dirname(dirs.src),
    // The time a build writes into the core (Azahar's build date): the pinned commit's, never now.
    ...(core.build.source_date_epoch !== undefined
      ? { SOURCE_DATE_EPOCH: String(core.build.source_date_epoch) }
      : {}),
  }
  // `build.cmake`: the arguments every platform's build takes; the platform entry's own `cmake` (the
  // linker's flags of one toolchain, an option one system needs) follows.
  const configure = [
    '-S',
    dirs.src,
    '-B',
    dirs.build,
    ...tools.configure,
    ...dependencies,
    ...core.build.cmake,
    ...(build.cmake ?? []),
  ]
  run(tools.cmake, configure, { env })
  run(
    tools.cmake,
    ['--build', dirs.build, '--config', 'Release', '--target', core.build.target, '--parallel', String(jobs)],
    { env },
  )

  const name = `${core.build.output}${tools.extension}`
  const found = findFiles(dirs.build, name)
  if (found.length !== 1) {
    fail(`the build produced ${found.length === 0 ? 'no' : found.length} ${name} in ${dirs.build}`)
  }
  const produced = found[0]
  fs.mkdirSync(dirs.out, { recursive: true })
  // A notice the build writes is kept in out/ beside the library, with its sha256 printed: a re-pin
  // needs both.
  const outputs = build.notices
    .filter(n => n.output !== undefined)
    .map(n => {
      const from = path.join(dirs.build, ...n.output.split('/'))
      if (!isFile(from)) fail(`${id}: the build did not write ${n.output} (cores.lock notices)`)
      const to = path.join(dirs.out, n.file)
      fs.copyFileSync(from, to)
      console.log(`${id} (${platform}): ${to}\n  sha256 ${sha256(fs.readFileSync(to))}`)
      return to
    })
  const file = path.join(dirs.out, build.library.file)
  fs.copyFileSync(produced, file)
  if (tools.strip) tools.strip(file)
  const bytes = fs.readFileSync(file)
  const actual = sha256(bytes)
  console.log(`${id} (${platform}): ${file}\n  sha256 ${actual}`)
  // Licence rule 4: a build that carries a key or certificate core-forbidden.mjs lists is never
  // installed, whatever its sha256 (the file stays in out/ to look at).
  const forbidden = forbiddenIn(id, bytes)
  if (forbidden.length > 0) {
    fail(`${id} (${platform}): ${file} holds ${forbidden.map(f => f.what).join('; ')}. Nothing was installed.`)
  }
  console.log(`${id} (${platform}): none of the forbidden bytes (core-forbidden.mjs) found`)
  if (actual !== build.library.sha256) {
    fail(
      `${id} (${platform}): the build's sha256 is ${actual}, cores.lock says ${build.library.sha256}.` +
        ` Nothing was installed; the file is ${file} (toolchain: ${tools.description}).` +
        ' Re-pin only on purpose: update cores.lock (library.sha256, built.toolchain), then generate.',
    )
  }
  // The licence and the notices (licences of what the core compiles in) come from the same archive,
  // or from the build's own output (`output`, copied into out/ above).
  const verified = (file, expected, what) => {
    const content = fs.readFileSync(file)
    if (sha256(content) !== expected) fail(`${id}: ${file} does not match cores.lock's ${what}`)
    return content
  }
  const fromSource = member => path.join(dirs.src, ...member.split('/'))
  const licence = verified(fromSource(core.build.license), core.license.sha256, 'license.sha256')
  // `repo`: a file kept in EmuDome's repository (Azahar's bundled licences: the texts its source
  // archive does not carry, assembled by scripts/azahar-notices.mjs).
  const noticeFile = n =>
    n.output !== undefined
      ? outputs.find(o => path.basename(o) === n.file)
      : n.repo !== undefined
        ? path.join(ROOT, ...n.repo.split('/'))
        : fromSource(n.member)
  const notices = build.notices.map((n, i) => verified(noticeFile(n), n.sha256, `notices[${i}].sha256`))
  install(bytes, licence, notices)
  // Installed: the source and build trees (about 100 MB) go; the archive and out/ stay. After a
  // failure they stay, to look at.
  fs.rmSync(dirs.src, { recursive: true, force: true })
  fs.rmSync(dirs.build, { recursive: true, force: true })
  return { file, sha256: actual, toolchain: tools.description }
}
