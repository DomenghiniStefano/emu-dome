// Builds emudome-test.nds from test.s: the GNU Arm toolchain (arm-none-eabi-as, -ld and -objcopy,
// on the PATH) assembles the ARM9 and the ARM7 program, then this script writes the NDS header
// around them: no file system, no banner, no logo (the header's logo area and logo CRC stay
// zero: a homebrew game is booted directly and not checked). The header CRC is filled in, so
// the library reads the file as a valid NDS game.
//
//     node build.mjs
//
// The committed ROM is what this gives with GNU Arm Embedded Toolchain 12.2 (binutils 2.40).

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.join(HERE, "test.s");
const OUT = path.join(HERE, "emudome-test.nds");

// Where each program runs: the ARM9 from main RAM, the ARM7 from its own work RAM.
const ARM9 = { cpu: 9, base: 0x02000000, march: ["-mcpu=arm946e-s"] };
const ARM7 = { cpu: 7, base: 0x037f8000, march: ["-mcpu=arm7tdmi"] };

const PREFIX = "arm-none-eabi-";

/** The flat binary of `test.s` for one CPU, linked at its load address. */
function assemble(program, work) {
  const object = path.join(work, `arm${program.cpu}.o`);
  const elf = path.join(work, `arm${program.cpu}.elf`);
  const bin = path.join(work, `arm${program.cpu}.bin`);
  const run = (tool, args) => execFileSync(PREFIX + tool, args, { stdio: "inherit" });
  run("as", [...program.march, `--defsym`, `CPU=${program.cpu}`, "-o", object, SOURCE]);
  run("ld", [
    "-nostdlib",
    "-e",
    "_start",
    `-Ttext=0x${program.base.toString(16)}`,
    "-o",
    elf,
    object,
  ]);
  run("objcopy", ["-O", "binary", elf, bin]);
  return readFileSync(bin);
}

/** CRC-16/MODBUS, as the NDS header uses it. */
export function crc16(data) {
  let crc = 0xffff;
  for (const b of data) {
    crc ^= b;
    for (let i = 0; i < 8; i++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
    }
  }
  return crc;
}

const align = (n, to) => Math.ceil(n / to) * to;

/** The ROM around two programs (`Buffer`s) loaded at the given addresses. */
export function makeRom(arm9, arm9Base, arm7, arm7Base) {
  // ARM9 after the 4 KiB header area (melonDS reads 0x1000 bytes of header): an ARM9 offset
  // under 0x4000 marks a homebrew game, which melonDS boots without the checks a retail card
  // gets (secure area, logo CRC), so the header needs nothing taken from a commercial card.
  const arm9At = 0x1000;
  const arm7At = align(arm9At + arm9.length, 0x200);
  const used = arm7At + arm7.length;
  const rom = Buffer.alloc(align(used, 0x200));
  arm9.copy(rom, arm9At);
  arm7.copy(rom, arm7At);

  const h = Buffer.alloc(0x200);
  h.write("EMUDOMETEST\0", 0x00, "latin1");
  h.write("EDTS", 0x0c, "latin1"); // game code
  h.write("00", 0x10, "latin1"); // maker code
  h[0x14] = 0; // capacity: 128 KiB
  [arm9At, arm9Base, arm9Base, arm9.length].forEach((v, i) => h.writeUInt32LE(v, 0x20 + 4 * i));
  [arm7At, arm7Base, arm7Base, arm7.length].forEach((v, i) => h.writeUInt32LE(v, 0x30 + 4 * i));
  h.writeUInt32LE(0x00586000, 0x60); // cartridge bus timings
  h.writeUInt32LE(0x001808f8, 0x64);
  h.writeUInt32LE(used, 0x80); // used size
  h.writeUInt32LE(0x4000, 0x84); // header size
  h.writeUInt16LE(crc16(h.subarray(0, 0x15e)), 0x15e);
  h.copy(rom, 0);
  return rom;
}

function build() {
  const work = mkdtempSync(path.join(tmpdir(), "emudome-nds-rom-"));
  try {
    const arm9 = assemble(ARM9, work);
    const arm7 = assemble(ARM7, work);
    const rom = makeRom(arm9, ARM9.base, arm7, ARM7.base);
    writeFileSync(OUT, rom);
    console.log(`${OUT} ${rom.length} bytes; ARM9 ${arm9.length} bytes, ARM7 ${arm7.length} bytes`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build();
}
