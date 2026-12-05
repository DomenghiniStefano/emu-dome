// Builds emudome-test.3dsx from test.s: the GNU Arm toolchain (arm-none-eabi-as, -ld and -objcopy,
// on the PATH) assembles and links the program where the 3DSX loader puts its three segments (code
// at 0x00100000, read-only data and data each on the next page boundary), then this script writes
// the 3DSX file around them (3dbrew «3DSX Format»): the extended header, three empty relocation
// tables (the program is linked at its load address, so nothing needs relocating), the segments,
// and an SMDH (3dbrew «SMDH») with EmuDome's own title and a drawn icon. No libctru, no devkitPro,
// nothing taken from Nintendo.
//
//     node build.mjs
//
// The committed file is what this gives with GNU Arm Embedded Toolchain 12.2 (binutils 2.40).

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.join(HERE, "test.s");
const OUT = path.join(HERE, "emudome-test.3dsx");

const PREFIX = "arm-none-eabi-";

// Where the 3DSX loader maps the code segment; the other two follow on page boundaries.
const BASE = 0x00100000;
const PAGE = 0x1000;

const LINKER_SCRIPT = `ENTRY(_start)
SECTIONS
{
  . = 0x${BASE.toString(16)};
  .text : { *(.text) }
  . = ALIGN(0x${PAGE.toString(16)});
  .rodata : { *(.rodata) }
  . = ALIGN(0x${PAGE.toString(16)});
  .data : { *(.data) }
  /DISCARD/ : { *(.ARM.attributes) }
}
`;

/** The three segments of `test.s` (`Buffer`s), linked at their load addresses. */
function assemble(work) {
  const object = path.join(work, "test.o");
  const elf = path.join(work, "test.elf");
  const script = path.join(work, "link.ld");
  writeFileSync(script, LINKER_SCRIPT);
  const run = (tool, args) => execFileSync(PREFIX + tool, args, { stdio: "inherit" });
  run("as", ["-mcpu=mpcore", "-o", object, SOURCE]);
  run("ld", ["-nostdlib", "-T", script, "-o", elf, object]);
  const section = (name) => {
    const bin = path.join(work, `${name.slice(1)}.bin`);
    run("objcopy", ["-O", "binary", "-j", name, elf, bin]);
    return readFileSync(bin);
  };
  return { code: section(".text"), rodata: section(".rodata"), data: section(".data") };
}

/** RGB565 of 8-bit channels. */
const rgb565 = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);

const GRAPHITE = rgb565(0x20, 0x21, 0x24);
const AMBER = rgb565(0xfa, 0xa4, 0x0f);

/** The icon's pixel at (x, y) of a `size` x `size` icon: a ring and a dot, the Circle Pad's dial. */
function iconPixel(x, y, size) {
  const s = size / 48;
  const dx = (x + 0.5) / s - 24;
  const dy = (y + 0.5) / s - 24;
  const d = Math.hypot(dx, dy);
  const dot = Math.hypot(dx - 6, dy + 6);
  return (d >= 15 && d <= 19) || dot <= 5 ? AMBER : GRAPHITE;
}

/** An SMDH icon: RGB565 in 8 x 8 tiles, left to right and top to bottom, Morton order inside. */
function icon(size) {
  const out = Buffer.alloc(size * size * 2);
  const tiles = size / 8;
  for (let tile = 0; tile < tiles * tiles; tile++) {
    const tx = (tile % tiles) * 8;
    const ty = Math.floor(tile / tiles) * 8;
    for (let i = 0; i < 64; i++) {
      const x = (i & 1) | ((i >> 1) & 2) | ((i >> 2) & 4);
      const y = ((i >> 1) & 1) | ((i >> 2) & 2) | ((i >> 3) & 4);
      out.writeUInt16LE(iconPixel(tx + x, ty + y, size), (tile * 64 + i) * 2);
    }
  }
  return out;
}

/** The SMDH: the same titles in all 16 languages, every region, the two icons. */
export function smdh() {
  const s = Buffer.alloc(0x36c0);
  s.write("SMDH", 0, "latin1");
  for (let lang = 0; lang < 16; lang++) {
    const at = 0x08 + lang * 0x200;
    s.write("EmuDome 3DS test", at, "utf16le");
    s.write("EmuDome input test: keys, Circle Pad, C-stick, touch", at + 0x80, "utf16le");
    s.write("EmuDome", at + 0x180, "utf16le");
  }
  s.writeUInt32LE(0x7fffffff, 0x2018); // region lockout: every region
  icon(24).copy(s, 0x2040);
  icon(48).copy(s, 0x24c0);
  return s;
}

/** The 3DSX file around the three segments, with no relocations and the SMDH at its end. */
export function make3dsx({ code, rodata, data }, meta) {
  const HEADER = 0x2c;
  const RELOC_HEADER = 8;
  const head = Buffer.alloc(HEADER + 3 * RELOC_HEADER);
  head.write("3DSX", 0, "latin1");
  head.writeUInt16LE(HEADER, 0x04);
  head.writeUInt16LE(RELOC_HEADER, 0x06);
  head.writeUInt32LE(0, 0x08); // format version
  head.writeUInt32LE(0, 0x0c); // flags
  head.writeUInt32LE(code.length, 0x10);
  head.writeUInt32LE(rodata.length, 0x14);
  head.writeUInt32LE(data.length, 0x18); // data, bss included
  head.writeUInt32LE(0, 0x1c); // bss
  const metaAt = head.length + code.length + rodata.length + data.length;
  head.writeUInt32LE(metaAt, 0x20);
  head.writeUInt32LE(meta.length, 0x24);
  head.writeUInt32LE(0, 0x28); // no RomFS
  // The relocation headers (absolute, relative per segment) stay zero: no relocation tables.
  return Buffer.concat([head, code, rodata, data, meta]);
}

function build() {
  const work = mkdtempSync(path.join(tmpdir(), "emudome-3ds-rom-"));
  try {
    const segments = assemble(work);
    for (const [name, bytes] of Object.entries(segments)) {
      if (bytes.length === 0) throw new Error(`the ${name} segment is empty`);
    }
    const rom = make3dsx(segments, smdh());
    writeFileSync(OUT, rom);
    const { code, rodata, data } = segments;
    console.log(
      `${OUT} ${rom.length} bytes; code ${code.length}, rodata ${rodata.length}, data ${data.length}`,
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build();
}
