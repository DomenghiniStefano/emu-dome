// Assembles patches/azahar/azahar-bundled-LICENSES.txt: the licence of every library and file the
// Azahar libretro core EmuDome builds for Android and Windows compiles in (cores.lock, azahar), with
// EmuDome's patches applied (no LibreSSL). The texts come from the pinned source tarball
// (`member`: a path in it, or `lines` of a file whose header is its licence) or, where the tarball
// carries none, from a canonical URL whose sha256 is pinned here (`url`).
//
// Which libraries the core links was read from its CMake (externals/CMakeLists.txt and
// src/*/CMakeLists.txt with ENABLE_LIBRETRO on Android) and from the libraries a Windows build
// links (the .lib files of its build folder: xbyak, Zydis and Zycore, dynarmic's x86-64 backend,
// are the ones Android does not have); THIRD_PARTY.md «Azahar» lists the same.
//
//   node scripts/azahar-notices.mjs write --source <the extracted tarball, its top folder>
//   node scripts/azahar-notices.mjs check --source <...>   fails when the file is not what write gives
//
// Then cores.lock's notice sha256 follows the file (azahar, every platform's notices).
// Downloads only the URLs below; reads the tarball's files as text, runs nothing from it.

import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const OUT = path.join(ROOT, 'patches', 'azahar', 'azahar-bundled-LICENSES.txt')
const TARBALL = 'azahar-unified-source-2126.2.tar.xz'

/** Every component, in the order the file lists them. */
const SECTIONS = [
  { name: 'Boost 1.90 (headers, Boost.Serialization, Boost.Iostreams)', spdx: 'BSL-1.0', member: 'externals/boost/LICENSE_1_0.txt' },
  { name: 'Crypto++ (cryptopp-modern 2026.5.1)', spdx: 'BSL-1.0 (compilation); files public domain', member: 'externals/cryptopp/LICENSE' },
  { name: 'dds-ktx', spdx: 'BSD-2-Clause', member: 'externals/dds-ktx/LICENSE' },
  { name: '{fmt} 12.0.0', spdx: 'MIT', member: 'externals/fmt/LICENSE' },
  { name: 'dynarmic 6.7.0', spdx: '0BSD', member: 'externals/dynarmic/LICENSE.txt' },
  { name: 'mcl 0.1.14 (bundled with dynarmic)', spdx: 'MIT', member: 'externals/dynarmic/externals/mcl/LICENSE' },
  { name: 'tsl::robin_map 1.3.0 (bundled with dynarmic)', spdx: 'MIT', member: 'externals/dynarmic/externals/robin-map/LICENSE' },
  { name: 'oaknut 2.0.2', spdx: 'MIT', member: 'externals/oaknut/LICENSE' },
  { name: 'xbyak 7.33.2 (bundled with dynarmic, x86-64 builds)', spdx: 'BSD-3-Clause', member: 'externals/dynarmic/externals/xbyak/COPYRIGHT' },
  { name: 'Zydis 4.0 (bundled with dynarmic, x86-64 builds)', spdx: 'MIT', member: 'externals/dynarmic/externals/zydis/LICENSE' },
  { name: 'Zycore (bundled with Zydis, x86-64 builds)', spdx: 'MIT', member: 'externals/dynarmic/externals/zycore/LICENSE' },
  { name: 'microprofile (headers, profiling compiled out)', spdx: 'Unlicense', member: 'externals/microprofile/microprofile.h', lines: [2, 21] },
  { name: 'nihstro (headers)', spdx: 'BSD-3-Clause', member: 'externals/nihstro/license.txt' },
  {
    name: 'FAAD2',
    spdx: 'GPL-2.0-or-later',
    note: [
      'Code from FAAD2 is copyright (c) Nero AG, www.nero.com',
      '(The "appropriate copyright message" FAAD2 requires under section 2(c) of the GPLv2.)',
    ],
    member: 'externals/faad2/faad2/COPYING',
  },
  {
    name: 'FFmpeg 6.0 headers (FFmpeg itself is loaded at run time only if present; none is shipped)',
    spdx: 'LGPL-2.1-or-later',
    url: 'https://raw.githubusercontent.com/FFmpeg/FFmpeg/n6.0/COPYING.LGPLv2.1',
    sha256: 'b634ab5640e258563c536e658cad87080553df6f34f62269a21d554844e58bfe',
  },
  { name: 'SoundTouch 2.3.3', spdx: 'LGPL-2.1-or-later', member: 'externals/soundtouch/COPYING.TXT' },
  { name: 'Teakra', spdx: 'MIT', member: 'externals/teakra/LICENSE' },
  {
    name: 'Zstandard 1.5.7 (with the seekable format)',
    spdx: 'BSD-3-Clause OR GPL-2.0-only (used under BSD-3-Clause)',
    member: 'externals/zstd/LICENSE',
  },
  { name: 'ENet 1.3.18', spdx: 'MIT', member: 'externals/enet/LICENSE' },
  {
    name: 'libretro-common',
    spdx: 'MIT',
    member: 'externals/libretro-common/libretro-common/include/libretro.h',
    lines: [1, 28],
  },
  {
    name: 'JSON for Modern C++ 3.11.2',
    spdx: 'MIT',
    url: 'https://raw.githubusercontent.com/nlohmann/json/v3.11.2/LICENSE.MIT',
    sha256: '86b998c792894ccb911a1cb7994f7a9652894e7a094c0b5e45be2f553f45cf14',
  },
  {
    name: 'cpp-httplib 0.14.0 (built without TLS)',
    spdx: 'MIT',
    url: 'https://raw.githubusercontent.com/yhirose/cpp-httplib/v0.14.0/LICENSE',
    sha256: '4b45cbe16d7b71b89ae6127e26e0d90a029198ca5e958ad8e3d0b8bbed364d8b',
  },
  { name: 'GameMode client header', spdx: 'BSD-3-Clause', member: 'externals/gamemode/include/gamemode_client.h', lines: [1, 31] },
  { name: 'LodePNG 20241228', spdx: 'Zlib', member: 'externals/lodepng/lodepng/LICENSE' },
  {
    name: 'glad 0.1.36 (the generated OpenGL / OpenGL ES loader)',
    spdx: 'MIT; Khronos specifications Apache-2.0',
    url: 'https://raw.githubusercontent.com/Dav1dde/glad/v0.1.36/LICENSE',
    sha256: '3d6e8bb9a06887b182a1da966937678b69fb8faeacf05dbf058cec8d0e4dc872',
  },
  { name: 'khrplatform.h (with glad)', spdx: 'MIT-style (Khronos)', member: 'externals/glad/include/KHR/khrplatform.h', lines: [1, 25] },
  { name: 'SPIRV-Headers 1.5.5', spdx: 'MIT-style (Khronos)', member: 'externals/spirv-headers/LICENSE' },
  { name: 'SPIRV-Tools v2025.2', spdx: 'Apache-2.0', member: 'externals/spirv-tools/LICENSE' },
  { name: 'glslang 15.3.0', spdx: 'BSD-3-Clause AND BSD-2-Clause AND MIT AND Apache-2.0', member: 'externals/glslang/LICENSE.txt' },
  { name: 'sirit', spdx: 'BSD-3-Clause', member: 'externals/sirit/sirit/LICENSE.txt' },
  { name: 'Vulkan Memory Allocator 3.2.1', spdx: 'MIT', member: 'externals/vma/LICENSE.txt' },
  { name: 'Vulkan-Headers 1.4.313', spdx: 'Apache-2.0 OR MIT', member: 'externals/vulkan-headers/LICENSE.md' },
  { name: 'Vulkan-Headers: Apache-2.0', spdx: 'Apache-2.0', member: 'externals/vulkan-headers/LICENSES/Apache-2.0.txt' },
  { name: 'Vulkan-Headers: MIT', spdx: 'MIT', member: 'externals/vulkan-headers/LICENSES/MIT.txt' },
  { name: 'xxHash 0.8.3', spdx: 'BSD-2-Clause', member: 'externals/xxHash/LICENSE' },
  {
    name: 'Open source system archives (shared font, bad word list, country list, Mii data)',
    spdx: 'GPL-2.0-or-later',
    note: [
      'externals/open_source_archives: generated by https://github.com/B3n30/citra_system_archives',
      '(its scripts: "GPLv2 or any later version"; the Mii data from the project\'s own custom images,',
      'commit 5e6b5df; the country list from its country.json, commit bbe60b5). Its licence follows;',
      'the shared font is drawn from Montserrat and GNU Unifont 10.0.05, whose licences come next.',
    ],
    url: 'https://raw.githubusercontent.com/B3n30/citra_system_archives/0baa5f5773432f04e3e671859780ded965c4248c/license.txt',
    sha256: 'ab15fd526bd8dd18a9e77ebc139656bf4d33e97fc7238cd11bf60e2b9b8666c6',
  },
  {
    name: 'Montserrat (in the shared font)',
    spdx: 'OFL-1.1',
    url: 'https://raw.githubusercontent.com/JulietaUla/Montserrat/v7.222/OFL.txt',
    sha256: '41f82bb4d24b304f30f7136bc47abdd083782e4265c984160f5649d1e78ea49c',
  },
  {
    name: 'GNU Unifont (in the shared font)',
    spdx: 'GPL-2.0-or-later WITH Font-exception-2.0',
    note: [
      'Unifont 10.0.05 was released under the GPL version 2 or later with the GNU font embedding',
      'exception; the text below is Unifoundry\'s licence file, which states the same terms (and',
      'adds the SIL Open Font License 1.1 for later releases).',
    ],
    url: 'https://unifoundry.com/LICENSE.txt',
    sha256: '1e74cb82bf476843e97c2596297b04219b1a7e51f7238944a8c031cb9401fa87',
  },
  { name: 'CityHash (Azahar src/common/cityhash.cpp)', spdx: 'MIT', member: 'src/common/cityhash.cpp', lines: [1, 29] },
  {
    name: 'Boost.Compute lru_cache, modified (Azahar src/common/static_lru_cache.h)',
    spdx: 'BSL-1.0',
    member: 'src/common/static_lru_cache.h',
    lines: [1, 14],
  },
  {
    name: 'ScaleForce texture filter (Azahar src/video_core/host_shaders/texture_filtering/scale_force.frag)',
    spdx: 'MIT',
    member: 'src/video_core/host_shaders/texture_filtering/scale_force.frag',
    lines: [1, 26],
  },
  {
    name: 'Anime4K texture filter (Azahar refine.frag, x_gradient.frag, y_gradient.frag)',
    spdx: 'MIT',
    member: 'src/video_core/host_shaders/texture_filtering/refine.frag',
    lines: [1, 23],
  },
]

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const RULE = '='.repeat(80)
const THIN = '-'.repeat(80)

const text = async (section, source) => {
  if (section.url) {
    const response = await fetch(section.url, { headers: { 'User-Agent': 'emudome-notices' } })
    if (!response.ok) throw new Error(`${section.url}: HTTP ${response.status}`)
    const bytes = Buffer.from(await response.arrayBuffer())
    if (sha256(bytes) !== section.sha256) {
      throw new Error(`${section.url}: sha256 ${sha256(bytes)}, this script pins ${section.sha256}`)
    }
    return bytes.toString('utf8')
  }
  const file = path.join(source, ...section.member.split('/'))
  const all = fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
  return section.lines ? all.split('\n').slice(section.lines[0] - 1, section.lines[1]).join('\n') : all
}

const assemble = async source => {
  const parts = [
    'Azahar libretro core, as built by EmuDome for Android and Windows: licences of what it compiles in',
    '',
    `Azahar itself (GPL-2.0-or-later; some files GPL-3.0-or-later) is licensed by azahar-license.txt,`,
    `next to this file. Built from ${TARBALL} (Azahar 2126.2) with EmuDome's patches`,
    '(patches/azahar/ in https://github.com/DomenghiniStefano/emu-dome): no built-in keys or',
    'ClCertA, no OpenSSL / LibreSSL. Each section names its source: a path in that tarball, or the',
    'URL its text was taken from. Generated by scripts/azahar-notices.mjs; do not edit by hand.',
    '',
  ]
  for (const s of SECTIONS) {
    const body = (await text(s, source)).replace(/\s+$/, '')
    parts.push(
      RULE,
      `${s.name}`,
      `Licence: ${s.spdx}`,
      `Source: ${s.url ?? `${TARBALL}: ${s.member}${s.lines ? `, lines ${s.lines[0]}-${s.lines[1]}` : ''}`}`,
      ...(s.note ?? []),
      THIN,
      body,
      '',
    )
  }
  return `${parts.join('\n')}\n`
}

const main = async () => {
  const [command, flag, source] = process.argv.slice(2)
  if (!['write', 'check'].includes(command) || flag !== '--source' || !source) {
    throw new Error('usage: node scripts/azahar-notices.mjs write|check --source <extracted tarball>')
  }
  if (!fs.existsSync(path.join(source, 'license.txt'))) throw new Error(`${source} is not the extracted tarball`)
  const result = await assemble(source)
  if (command === 'write') {
    fs.writeFileSync(OUT, result)
    console.log(`wrote ${path.relative(ROOT, OUT)}, sha256 ${sha256(Buffer.from(result))}`)
    return
  }
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : null
  if (current !== result) throw new Error(`${path.relative(ROOT, OUT)} is not what write gives`)
  console.log(`${path.relative(ROOT, OUT)} is up to date, sha256 ${sha256(Buffer.from(result))}`)
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
