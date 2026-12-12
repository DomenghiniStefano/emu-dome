@ EmuDome input test ROM for the Nintendo DS: no text, only shapes and colours.
@ One source for both CPUs: build.mjs assembles it twice with the GNU Arm toolchain, once with
@ CPU = 9 (the ARM9 program) and once with CPU = 7 (the ARM7 program).
@ Only meant to check core, both screens, keys, touch and the lid without using commercial games.
@
@ Both screens are 256 x 192 direct-colour bitmaps (BG mode 5, BG2 as a 256 x 256 bitmap, 15-bit
@ BGR with bit 15 set = opaque): engine A (top) from VRAM bank A, engine B (bottom) from bank C.
@
@ Top screen:    black, one 24 x 24 box per key, dark grey while released and its own colour while
@                held: A, B, X, Y, L, R, Start, Select, the four directions, and the lid (lit while
@                it is closed). Where each box is and its colour: README.md and the core's test.
@ Bottom screen: the trail of the stylus. A 5 x 5 white dot is drawn at the touch point every
@                frame the pen is down, so a stroke stays on the screen and a gap where the pen
@                stopped is a gap in the trail. A short touch (12 frames or fewer) is a tap: it
@                clears the screen and leaves one 9 x 9 yellow dot at the touch point.
@                The backdrop colour (palette entry 0, seen where nothing is drawn) still encodes
@                the point being touched: red = x / 8, green = y / 8, blue = 16; blue 31 when the
@                pen is up.
@
@ The ARM7 owns the SPI bus (touch controller) and the keys X, Y and the lid (EXTKEYIN), so it
@ leaves them in main RAM for the ARM9:
@   0x02300000  word: bit 31 pen down, bits 0-7 x, bits 8-15 y
@   0x02300004  halfword: EXTKEYIN as read (bit 0 X, bit 1 Y, bit 6 pen: 0 = down;
@               bit 7 hinge: 1 = lid closed)
@   0x02300008  word: the highest microphone sample since the ARM9 last cleared it (12 bits)
@   0x0230000C  word: the lowest one (0xFFFF = none); the ARM9 clears both after every frame
@ The microphone is the touch controller's AUX input (SPI, control byte 0xE4); the ARM7 reads it
@ in its loop. Top screen: its bar (BAR_*), the highest minus the lowest sample of the frame.
@ The ARM7 also takes the VBlank interrupt, as games do, so an Action Replay code runs (the cheat
@ engine runs on that interrupt). The ARM9 reads the `boxes` table every frame: a code that
@ writes it (L's x, y at 0x02000004 / 0x02000008) moves a box. The table is the first thing in
@ the program, right after the jump over it, so those addresses stay put when the code grows.

.equ TOUCH,     0x02300000
.equ VRAM_TOP,  0x06000000      @ engine A background: bank A
.equ VRAM_BOT,  0x06200000      @ engine B background: bank C
.equ GREY,      0xC210          @ released box: 0x4210 + opaque bit
.equ BAR_X,     8               @ the microphone's level bar on the top screen: its track
.equ BAR_Y,     178
.equ BAR_W,     240
.equ BAR_H,     10

.arm
.text
.global _start

.if CPU == 9
@ ------------------------------------------------------------------------------------------
@ ARM9
@ ------------------------------------------------------------------------------------------
_start:
    b main9

@ x, y of the box's top left corner, the colour held (15-bit BGR with bit 15 set), the bit of the
@ key mask it follows.
boxes:
    .word 8,   8,   0xFE80, 9       @ L
    .word 224, 8,   0xD014, 8       @ R
    .word 36,  60,  0xFC00, 6       @ Up
    .word 36,  116, 0xFC1F, 7       @ Down
    .word 8,   88,  0x81FF, 5       @ Left
    .word 64,  88,  0xFFFF, 4       @ Right
    .word 92,  150, 0xFFE0, 2       @ Select
    .word 140, 150, 0x83E0, 3       @ Start
    .word 200, 116, 0x83FF, 1       @ B
    .word 228, 88,  0x801F, 0       @ A
    .word 200, 60,  0xC31F, 10      @ X
    .word 172, 88,  0xD3EC, 11      @ Y
    .word 116, 8,   0x83F0, 12      @ lid closed

main9:
    ldr r0, =0x04000304     @ POWCNT1
    ldr r1, =0x8203         @ LCDs on, 2D engines A and B on, engine A on the top screen
    strh r1, [r0]
    ldr r0, =0x04000240     @ VRAMCNT_A, _B, _C
    mov r1, #0x81           @ bank A: engine A background
    strb r1, [r0]
    mov r1, #0x84           @ bank C: engine B background
    strb r1, [r0, #2]

    @ Both engines: display mode 1 (graphics), BG mode 5, BG2 on, a 256 x 256 direct-colour
    @ bitmap at the start of its bank, no rotation or scaling.
    ldr r0, =0x04000000
    ldr r1, =0x00010405
    ldr r2, =0x4084         @ BG2CNT: 256 x 256, direct colour (bit 7) bitmap (bit 2)
    mov r3, #0x100          @ BG2PA = BG2PD = 1.0
    mov r4, #0
    bl engine
    ldr r0, =0x04001000
    bl engine

    ldr r0, =VRAM_TOP       @ top: opaque black
    ldr r1, =0x80008000
    bl fill
    ldr r0, =VRAM_BOT       @ bottom: transparent (the backdrop shows)
    mov r1, #0
    bl fill

    mov r6, #0              @ frames the pen has been down
    mov r7, #0              @ last touch x
    mov r8, #0              @ last touch y

frame:
    @ wait for the start of the next vertical blank (VCOUNT = 192), no interrupts
    ldr r0, =0x04000006
leave:
    ldrh r1, [r0]
    cmp r1, #192
    beq leave
enter:
    ldrh r1, [r0]
    cmp r1, #192
    bne enter

    @ ---- top screen: the keys held, one bit each (see `boxes`): bits 0-9 KEYINPUT, 10 X, 11 Y,
    @ 12 lid closed
    ldr r0, =0x04000130     @ KEYINPUT, a bit at 0 = pressed
    ldrh r1, [r0]
    mvn r1, r1
    mov r11, r1, lsl #22
    mov r11, r11, lsr #22
    ldr r0, =(TOUCH + 4)
    ldrh r1, [r0]           @ EXTKEYIN from the ARM7
    mvn r2, r1
    and r2, r2, #3          @ X, Y
    orr r11, r11, r2, lsl #10
    and r2, r1, #0x80       @ lid closed
    orr r11, r11, r2, lsl #5
    ldr r12, =GREY
    ldr r9, =boxes
    mov r10, #13
box:
    ldr r0, [r9], #4        @ x
    ldr r1, [r9], #4        @ y
    ldr r3, [r9], #4        @ colour held
    ldr r2, [r9], #4        @ bit
    mov r2, r11, lsr r2
    tst r2, #1
    moveq r3, r12
    ldr r4, =VRAM_TOP
    add r4, r4, r1, lsl #9
    add r4, r4, r0, lsl #1
    mov r0, r4
    mov r1, #24
    mov r2, #24
    bl rect
    subs r10, r10, #1
    bne box

    @ ---- top screen: the microphone's level bar. The ARM7 keeps the highest and the lowest
    @ sample it read since the last frame; the bar is their difference, so a constant level
    @ (silence, whatever its offset) is an empty bar and blowing or noise fills it.
    ldr r0, =(TOUCH + 8)
    ldr r1, [r0]            @ highest sample
    ldr r2, [r0, #4]        @ lowest sample
    mov r3, #0              @ start a new window
    str r3, [r0]
    ldr r3, =0xFFFF
    str r3, [r0, #4]
    subs r9, r1, r2         @ level, 12 bits
    movmi r9, #0            @ no sample in the window
    mov r2, #15             @ 4095 -> 240 pixels
    mul r9, r2, r9
    mov r9, r9, lsr #8
    cmp r9, #BAR_W
    movhi r9, #BAR_W        @ the bar's width in pixels
    ldr r0, =(VRAM_TOP + (BAR_Y << 9) + (BAR_X << 1))
    mov r1, #BAR_W
    mov r2, #BAR_H
    ldr r3, =GREY           @ the track
    bl rect
    cmp r9, #0
    beq bottom
    ldr r0, =(VRAM_TOP + (BAR_Y << 9) + (BAR_X << 1))
    mov r1, r9
    mov r2, #BAR_H
    ldr r3, =0xFE00         @ the level: azure
    bl rect

    @ ---- bottom screen: the stylus
bottom:
    ldr r0, =TOUCH
    ldr r2, [r0]            @ bit 31 pen down, bits 0-7 x, bits 8-15 y
    tst r2, #0x80000000
    beq pen_up
    and r7, r2, #0xFF
    mov r8, r2, lsr #8
    and r8, r8, #0xFF
    cmp r6, #255
    addlo r6, r6, #1
    and r9, r2, #0xF8
    mov r12, r9, lsr #3     @ red = x / 8
    and r9, r2, #0xF800
    orr r12, r12, r9, lsr #6 @ green = y / 8 (bits 5-9)
    orr r12, r12, #0x4000   @ blue = 16 (bits 10-14)
    mov r0, r7
    mov r1, r8
    mov r2, #5
    ldr r3, =0xFFFF         @ the trail: white
    bl dot
    b backdrop
pen_up:
    ldr r12, =0x7C00        @ blue 31
    cmp r6, #0
    beq backdrop
    cmp r6, #12
    bhi lifted
    ldr r0, =VRAM_BOT       @ a tap: clear the trail, leave one dot
    mov r1, #0
    bl fill
    mov r0, r7
    mov r1, r8
    mov r2, #9
    ldr r3, =0x83FF         @ yellow
    bl dot
lifted:
    mov r6, #0
backdrop:
    ldr r0, =0x05000400     @ engine B palette, entry 0 = bottom screen backdrop
    strh r12, [r0]
    b frame

@ One engine's registers. In: r0 = its DISPCNT, r1 = DISPCNT value, r2 = BG2CNT value,
@ r3 = BG2PA / BG2PD, r4 = 0.
engine:
    str r1, [r0]
    strh r2, [r0, #0x0C]
    strh r3, [r0, #0x20]    @ BG2PA
    strh r4, [r0, #0x22]    @ BG2PB
    strh r4, [r0, #0x24]    @ BG2PC
    strh r3, [r0, #0x26]    @ BG2PD
    str r4, [r0, #0x28]     @ BG2X
    str r4, [r0, #0x2C]     @ BG2Y
    bx lr

@ A whole bank (128 KiB) set to the word in r1, from the address in r0. Clobbers r0, r2.
fill:
    ldr r2, =0x8000
1:
    str r1, [r0], #4
    subs r2, r2, #1
    bne 1b
    bx lr

@ A rectangle of halfwords. In: r0 = address of its top left pixel, r1 = width, r2 = height,
@ r3 = colour. Clobbers r0, r2, r4, r5.
rect:
1:
    mov r4, r0
    mov r5, r1
2:
    strh r3, [r4], #2
    subs r5, r5, #1
    bne 2b
    add r0, r0, #512        @ next row of the 256-pixel-wide bitmap
    subs r2, r2, #1
    bne 1b
    bx lr

@ A square dot on the bottom screen, kept inside it. In: r0 = x, r1 = y of its centre,
@ r2 = its side (odd), r3 = colour. Clobbers r0, r1, r2, r4, r5.
dot:
    mov r4, r2, lsr #1
    subs r0, r0, r4
    movmi r0, #0
    subs r1, r1, r4
    movmi r1, #0
    rsb r4, r2, #256
    cmp r0, r4
    movhi r0, r4
    rsb r4, r2, #192
    cmp r1, r4
    movhi r1, r4
    ldr r4, =VRAM_BOT
    add r4, r4, r1, lsl #9
    add r0, r4, r0, lsl #1
    mov r1, r2
    b rect                  @ r2 = height = side; returns to the caller

.ltorg

.else
@ ------------------------------------------------------------------------------------------
@ ARM7
@ ------------------------------------------------------------------------------------------
_start:
    @ Take the VBlank interrupt, as every DS game does: an Action Replay (and melonDS's cheat
    @ engine with it) runs its codes when the ARM7 takes it, so without it no cheat would ever
    @ run. The handler only acknowledges it; the BIOS calls it through 0x0380FFFC.
    ldr r0, =0x0380FFFC
    ldr r1, =irq7
    str r1, [r0]
    ldr r0, =0x04000004     @ DISPSTAT: VBlank IRQ on
    mov r1, #0x08
    strh r1, [r0]
    ldr r0, =0x04000208     @ IME (IE at +8, IF at +0xC)
    mov r1, #1
    str r1, [r0, #8]        @ IE: VBlank only
    mvn r2, #0
    str r2, [r0, #0xC]      @ IF: nothing pending
    str r1, [r0]            @ IME on
    mrs r1, cpsr
    bic r1, r1, #0x80       @ IRQs on in the CPU
    msr cpsr_c, r1

    ldr r0, =0x040001C0     @ SPICNT (SPIDATA at +2)
    ldr r5, =TOUCH          @ words for the ARM9
    ldr r10, =0x04000136    @ EXTKEYIN, bit 6 at 0 = pen down
    mov r2, #0              @ the microphone's window: highest and lowest sample so far
    str r2, [r5, #8]
    ldr r2, =0xFFFF
    str r2, [r5, #12]
loop7:
    ldrh r2, [r10]
    strh r2, [r5, #4]       @ the keys X, Y and the lid, as they are
    mov r4, #0xE4           @ touch controller: the AUX input, where the microphone is wired
    bl adc7                 @ (channel 6, single-ended), 12 bits
    ldr r1, [r5, #8]        @ highest
    cmp r6, r1
    strhi r6, [r5, #8]
    ldr r1, [r5, #12]       @ lowest
    cmp r6, r1
    strlo r6, [r5, #12]
    ldrh r2, [r10]
    tst r2, #0x40
    movne r3, #0
    strne r3, [r5]
    bne loop7
    mov r4, #0xD0           @ touch controller: measure X, 12 bits
    bl adc7
    mov r8, r6, lsr #4      @ the core gives x * 16
    mov r4, #0x90           @ measure Y
    bl adc7
    mov r9, r6, lsr #4
    orr r8, r8, r9, lsl #8
    orr r8, r8, #0x80000000
    str r8, [r5]
    b loop7

@ One conversion of the touch controller: command in r4, the 12-bit result in r6.
adc7:
    ldr r1, =0x8A01         @ SPI on, touch controller, chip select held, 2 MHz
    strh r1, [r0]
    strh r4, [r0, #2]       @ the command
1:
    ldrh r2, [r0]
    tst r2, #0x80           @ busy
    bne 1b
    mov r2, #0
    strh r2, [r0, #2]
2:
    ldrh r2, [r0]
    tst r2, #0x80
    bne 2b
    ldrh r6, [r0, #2]       @ high byte
    and r6, r6, #0xFF
    ldr r1, =0x8201         @ last byte: chip select released afterwards
    strh r1, [r0]
    mov r2, #0
    strh r2, [r0, #2]
3:
    ldrh r2, [r0]
    tst r2, #0x80
    bne 3b
    ldrh r7, [r0, #2]       @ low byte
    and r7, r7, #0xFF
    orr r6, r7, r6, lsl #8
    mov r6, r6, lsr #3
    bx lr

@ The IRQ handler, called by the BIOS (which saves r0-r3, r12 and lr): every pending interrupt
@ acknowledged, nothing else.
irq7:
    ldr r0, =0x04000214     @ IF
    ldr r1, [r0]
    str r1, [r0]
    bx lr

.ltorg
.endif
