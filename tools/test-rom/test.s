@ EmuDome input test ROM for the Game Boy Advance: no text, only shapes and colours.
@ Mode 3 (240x160, 15-bit BGR). One 24x24 box per key: dark grey when released,
@ the key's own colour while pressed. A bar along the bottom grows one pixel
@ column per frame (240 frames per lap) to show pauses, speed and rewind.
@ Only meant to check core, video and input without using commercial games.
@ The layout is also written down in README.md and in the core's test (input_rom).
.arm
.section .text
.global _start
_start:
    b start
    .space 156              @ logo (not checked by the replacement BIOS)
    .ascii "EMUDOMETEST "   @ title, 12 bytes
    .ascii "ETST"           @ game code
    .ascii "00"             @ maker code
    .byte 0x96, 0, 0        @ fixed value, unit code, device type
    .space 7
    .byte 0                 @ version
    .byte 0                 @ checksum, computed by build.py
    .space 2
start:
    mov r0, #0x04000000
    ldr r1, =0x0403         @ mode 3, BG2 on
    strh r1, [r0]
    mov r11, #0             @ frame counter, 0..239
    ldr r12, =0x4210        @ released grey
    ldr r10, =0xFFFF        @ last KEYINPUT drawn (none yet)
frame:
    @ wait for the start of the next vertical blank (VCOUNT = 160), no interrupts
    ldr r2, =0x04000006
wait_out:
    ldrh r3, [r2]
    cmp r3, #160
    bhs wait_out            @ still in a blank: wait for it to end
wait_in:
    ldrh r3, [r2]
    cmp r3, #160
    blo wait_in
    ldr r2, =0x04000130     @ KEYINPUT, bit at 0 = pressed
    ldrh r7, [r2]
    cmp r7, r10             @ boxes are drawn again only when a key changed,
    beq bar                 @ so a frame's work stays well inside the blank
    mov r10, r7
    ldr r8, =boxes
    mov r9, #10
box:
    ldrh r0, [r8], #2       @ x
    ldrh r1, [r8], #2       @ y
    ldrh r2, [r8], #2       @ key bit
    ldrh r4, [r8], #2       @ colour while pressed
    tst r7, r2
    movne r4, r12
    bl rect
    subs r9, r9, #1
    bne box
bar:
    @ frame bar: 8 rows at y = 148; column r11 turns white, a new lap clears the bar
    ldr r5, =0x06000000 + 148*240*2
    cmp r11, #0
    bne bar_col
    mov r6, #8*240          @ clear the whole bar
bar_clear:
    strh r12, [r5], #2
    subs r6, r6, #1
    bne bar_clear
    ldr r5, =0x06000000 + 148*240*2
bar_col:
    add r5, r5, r11, lsl #1
    ldr r4, =0x7FFF
    mov r6, #8
bar_px:
    strh r4, [r5]
    add r5, r5, #480
    subs r6, r6, #1
    bne bar_px
    add r11, r11, #1
    cmp r11, #240
    moveq r11, #0
    b frame

@ fills a 24x24 box at (r0, r1) with the colour in r4
rect:
    mov r5, r1, lsl #4
    sub r5, r5, r1          @ y * 15
    mov r5, r5, lsl #4      @ y * 240
    add r5, r5, r0
    mov r5, r5, lsl #1
    add r5, r5, #0x06000000
    mov r6, #24
rect_row:
    mov r3, #24
rect_px:
    strh r4, [r5], #2
    subs r3, r3, #1
    bne rect_px
    add r5, r5, #432        @ 240*2 - 24*2
    subs r6, r6, #1
    bne rect_row
    bx lr
.pool
.align 2
@ x, y, KEYINPUT bit, colour pressed (BGR555)
boxes:
    .hword 8, 8, 0x200, 0x7E80      @ L
    .hword 208, 8, 0x100, 0x5014    @ R
    .hword 36, 50, 0x040, 0x7C00    @ Up
    .hword 36, 106, 0x080, 0x7C1F   @ Down
    .hword 10, 78, 0x020, 0x01FF    @ Left
    .hword 62, 78, 0x010, 0x7FFF    @ Right
    .hword 90, 100, 0x004, 0x7FE0   @ Select
    .hword 126, 100, 0x008, 0x03E0  @ Start
    .hword 172, 100, 0x002, 0x03FF  @ B
    .hword 204, 76, 0x001, 0x001F   @ A
