@ EmuDome input test ROM for the Nintendo 3DS: no text, only shapes and colours.
@ A freestanding ARM11 program (no libctru, no devkitPro): it talks to the system through raw
@ system calls and service requests, as documented on 3dbrew (https://www.3dbrew.org: «SVC»,
@ «IPC», «Services API», «GSP Services», «HID Services», «HID Shared Memory», «IR Services»).
@ build.mjs links it where the 3DSX loader puts the segments (code at 0x00100000, read-only data
@ and data each on the next page), so the file needs no relocations, and writes the .3dsx.
@ Only meant to check the core, both screens, the keys, the Circle Pad, the C-stick and the touch
@ screen without using commercial games.
@
@ Both screens are RGB565 framebuffers in the linear heap. A 3DS framebuffer is stored turned
@ by 90 degrees: each screen column x is 240 pixels in memory, from the bottom of the screen to
@ the top, so the screen pixel (x, y) is at (x * 240 + 239 - y) * 2.
@
@ Top screen (400 x 240): black, one 24 x 24 box per key, grey while released and its own colour
@                while held: A, B, X, Y, L, R, ZL, ZR, Start, Select, the four directions. Two
@                81 x 81 dials: the Circle Pad (left) and the C-stick (right), a grey ring for the
@                full travel (radius 38-39), a grey 3 x 3 mark at the centre and a 9 x 9 round dot
@                where the stick is (full travel, 154, at 36 pixels from the centre). Where
@                each box is and its colour: README.md. The C-stick's ring is dark red when the
@                ir:rst service could not be opened (then ZL, ZR and the C-stick stay at rest).
@ Bottom screen (320 x 240): the trail of the stylus, as the DS test ROM draws it. A 5 x 5 white
@                dot at the touch point at every pass while the pen is down, so a stroke stays on
@                the screen and a lift leaves a gap. A touch shorter than 200 ms (12 frames) is a
@                tap: it clears the screen and leaves one 9 x 9 yellow dot. A 10 x 10 box in the
@                top left corner says what the game reads: blue while the pen is up; while it is
@                down red = x / 10, green = y / 4 (RGB565: 5 and 6 bits), blue = 16.
@ The whole top screen is red while the program starts: it stays red when a service it needs
@ (hid:USER) could not be opened.

.equ HID_MEM,   0x10000000      @ where hid:USER's shared memory is mapped
.equ RST_MEM,   0x10001000      @ where ir:rst's shared memory is mapped
.equ FB_BYTES,  0x55000         @ both framebuffers, page aligned
.equ BOTTOM_AT, 0x2EE00         @ the bottom framebuffer after the top one (400 * 240 * 2)
.equ GREY,      0x4208          @ released box, rings, centre marks (RGB565 8, 16, 8)
.equ WHITE,     0xFFFF
.equ YELLOW,    0xFFE0
.equ DARK_RED,  0x8000
.equ RED,       0xF800
.equ BLUE,      0x001F
.equ TAP_TICKS, 53622371        @ 200 ms of the 268 111 856 Hz system tick

@ The thread's IPC command buffer (TLS + 0x80) into \reg.
.macro cmdbuf reg
    mrc p15, 0, \reg, c13, c0, 3
    add \reg, \reg, #0x80
.endm

.arm
.text
.global _start

_start:
    @ ---- srv: (svcConnectToPort 0x2D: r1 = the port's name; r0 = result, r1 = handle)
    ldr r1, =name_srv
    svc 0x2D
    cmp r0, #0
    bne fail
    ldr r2, =srv_handle
    str r1, [r2]
    @ srv:RegisterClient (0x00010002): the kernel fills in the process id (descriptor 0x20)
    cmdbuf r4
    ldr r0, =0x00010002
    str r0, [r4]
    mov r0, #0x20
    str r0, [r4, #4]
    ldr r0, =srv_handle
    ldr r0, [r0]
    svc 0x32                @ svcSendSyncRequest
    cmp r0, #0
    bne fail

    @ ---- gsp::Gpu, and the framebuffers in the linear heap
    ldr r0, =name_gsp
    mov r1, #8
    bl service
    cmp r0, #0
    bne fail
    ldr r2, =gsp_handle
    str r1, [r2]
    @ AcquireRight (0x00160042): flags 0, this process (handle 0xFFFF8001, copied). Without the
    @ right GSP refuses SetBufferSwap.
    cmdbuf r4
    ldr r0, =0x00160042
    str r0, [r4]
    mov r0, #0
    str r0, [r4, #4]
    str r0, [r4, #8]        @ one handle, copied
    ldr r0, =0xFFFF8001
    str r0, [r4, #12]
    mov r0, r1
    svc 0x32
    cmp r0, #0
    bne fail
    ldr r0, [r4, #4]
    cmp r0, #0
    blt fail                @ an error; «already done» is a success code
    ldr r0, =0x10003        @ svcControlMemory: commit, linear heap
    mov r1, #0
    mov r2, #0
    ldr r3, =FB_BYTES
    mov r4, #3              @ read / write
    svc 0x01                @ r0 = result, r1 = address
    cmp r0, #0
    bne fail
    ldr r2, =top_fb
    str r1, [r2]
    ldr r3, =BOTTOM_AT
    add r1, r1, r3
    str r1, [r2, #4]
    @ red while starting: the top screen
    ldr r0, =top_fb
    ldr r0, [r0]
    ldr r1, =48000          @ 400 * 240 / 2 words
    ldr r2, =(RED | RED << 16)
    bl fill
    ldr r0, =bottom_fb
    ldr r0, [r0]
    ldr r1, =38400          @ 320 * 240 / 2 words
    mov r2, #0
    bl fill
    mov r0, #0              @ the top screen
    ldr r1, =top_fb
    ldr r1, [r1]
    bl show
    mov r0, #1              @ the bottom screen
    ldr r1, =bottom_fb
    ldr r1, [r1]
    bl show

    @ ---- hid:USER: GetIPCHandles (0x000A0000), then its shared memory mapped read-only
    ldr r0, =name_hid
    mov r1, #8
    bl service
    cmp r0, #0
    bne fail
    cmdbuf r4
    ldr r0, =0x000A0000
    str r0, [r4]
    mov r0, r1
    svc 0x32
    cmp r0, #0
    bne fail
    ldr r0, [r4, #4]
    cmp r0, #0
    bne fail
    ldr r0, [r4, #12]       @ the shared memory's handle
    ldr r1, =HID_MEM
    mov r2, #1              @ read
    mov r3, #0x10000000     @ the other process's permission: «don't care»
    svc 0x1F                @ svcMapMemoryBlock
    cmp r0, #0
    bne fail

    @ ---- ir:rst (ZL, ZR, the C-stick): GetHandles (0x00010000), the memory mapped, then
    @ Initialize (0x00020080: update period 4 ms, C-stick as directions). Not fatal.
    ldr r0, =name_rst
    mov r1, #6
    bl service
    cmp r0, #0
    bne no_rst
    mov r5, r1
    cmdbuf r4
    ldr r0, =0x00010000
    str r0, [r4]
    mov r0, r5
    svc 0x32
    cmp r0, #0
    bne no_rst
    ldr r0, [r4, #4]
    cmp r0, #0
    bne no_rst
    ldr r0, [r4, #12]
    ldr r1, =RST_MEM
    mov r2, #1
    mov r3, #0x10000000
    svc 0x1F
    cmp r0, #0
    bne no_rst
    ldr r0, =0x00020080
    str r0, [r4]
    mov r0, #4
    str r0, [r4, #4]
    mov r0, #0
    str r0, [r4, #8]
    mov r0, r5
    svc 0x32
    cmp r0, #0
    bne no_rst
    ldr r0, [r4, #4]
    cmp r0, #0
    bne no_rst
    ldr r0, =rst_ok
    mov r1, #1
    str r1, [r0]
no_rst:

    @ ---- started: the top screen black
    ldr r0, =top_fb
    ldr r0, [r0]
    ldr r1, =48000
    mov r2, #0
    bl fill

frame:
    @ ---- the keys: HID's latest pad entry (index at 0x10, 8 entries of 0x10 bytes at 0x28:
    @ keys held, pressed, released, Circle Pad x, y), and ir:rst's (index at 0x10, entries at
    @ 0x18: keys held with ZL bit 14 and ZR bit 15, pressed, released, C-stick x, y)
    ldr r0, =HID_MEM
    ldr r1, [r0, #0x10]
    and r1, r1, #7
    add r0, r0, #0x28
    add r0, r0, r1, lsl #4
    ldr r10, [r0]
    ldr r1, =0xFFF          @ A, B, Select, Start, Right, Left, Up, Down, R, L, X, Y
    and r10, r10, r1
    ldrsh r6, [r0, #0x0C]   @ Circle Pad x, y
    ldrsh r7, [r0, #0x0E]
    mov r8, #0              @ C-stick x, y
    mov r9, #0
    ldr r0, =rst_ok
    ldr r0, [r0]
    cmp r0, #0
    beq keys_read
    ldr r0, =RST_MEM
    ldr r1, [r0, #0x10]
    and r1, r1, #7
    add r0, r0, #0x18
    add r0, r0, r1, lsl #4
    ldr r1, [r0]
    and r1, r1, #0xC000     @ ZL, ZR
    orr r10, r10, r1
    ldrsh r8, [r0, #0x0C]
    ldrsh r9, [r0, #0x0E]
keys_read:
    mov r0, r10
    bl boxes_draw

    @ ---- the two dials
    mov r0, #72
    mov r1, #96
    mov r2, r6
    mov r3, r7
    ldr r4, =WHITE
    ldr r5, =GREY
    bl dial
    ldr r0, =328
    mov r1, #96
    mov r2, r8
    mov r3, r9
    ldr r4, =YELLOW
    ldr r5, =GREY
    ldr r6, =rst_ok
    ldr r6, [r6]
    cmp r6, #0
    ldreq r5, =DARK_RED
    bl dial

    @ ---- the stylus
    bl stylus

    @ ---- about one HID update (4.27 ms) later, again
    ldr r0, =4000000        @ svcSleepThread, nanoseconds in r0 (low) and r1 (high)
    mov r1, #0
    svc 0x0A
    b frame

@ Nothing more can be done: sleep for ever (the top screen stays red when it is set up).
fail:
    ldr r0, =100000000
    mov r1, #0
    svc 0x0A
    b fail

@ srv:GetServiceHandle (0x00050100). In: r0 = the name (8 bytes, NUL padded), r1 = its length.
@ Out: r0 = result (the request's, else the service's), r1 = the session's handle.
service:
    push {r4, lr}
    cmdbuf r4
    ldr r2, =0x00050100
    str r2, [r4]
    ldr r2, [r0]
    str r2, [r4, #4]
    ldr r2, [r0, #4]
    str r2, [r4, #8]
    str r1, [r4, #12]
    mov r2, #0              @ flags: wait while the service's port is full
    str r2, [r4, #16]
    ldr r0, =srv_handle
    ldr r0, [r0]
    svc 0x32
    cmp r0, #0
    ldreq r0, [r4, #4]
    ldr r1, [r4, #12]
    pop {r4, pc}

@ gsp::Gpu SetBufferSwap (0x00050200): a screen shows the RGB565 framebuffer at an address.
@ In: r0 = the screen (0 top, 1 bottom), r1 = the framebuffer. The info: framebuffer 0 set, its
@ left and right addresses, stride 480, format 2 (RGB565), framebuffer 0 shown.
show:
    push {r4, lr}
    cmdbuf r4
    ldr r2, =0x00050200
    str r2, [r4]
    str r0, [r4, #4]
    mov r2, #0
    str r2, [r4, #8]
    str r1, [r4, #12]
    str r1, [r4, #16]
    mov r2, #480
    str r2, [r4, #20]
    mov r2, #2
    str r2, [r4, #24]
    mov r2, #0
    str r2, [r4, #28]
    str r2, [r4, #32]
    ldr r0, =gsp_handle
    ldr r0, [r0]
    svc 0x32
    pop {r4, pc}

@ Words set to one value. In: r0 = address, r1 = count, r2 = the word. Clobbers r0, r1.
fill:
    str r2, [r0], #4
    subs r1, r1, #1
    bne fill
    bx lr

@ A rectangle. In: r0 = framebuffer, r1 = x, r2 = y of its top left corner, r3 = width,
@ r4 = height, r5 = colour. Clobbers r0-r3, r12.
rect:
    rsb r2, r2, #239        @ the top edge's place in the column
    mov r12, #240
    mla r1, r12, r1, r2
    add r0, r0, r1, lsl #1
1:
    mov r1, r0
    mov r2, r4
2:
    strh r5, [r1], #-2      @ down the screen = back in memory
    subs r2, r2, #1
    bne 2b
    add r0, r0, #480        @ the next column
    subs r3, r3, #1
    bne 1b
    bx lr

@ The key boxes. In: r0 = the keys held, one bit each (HID's bits, ZL 14, ZR 15).
boxes_draw:
    push {r4-r11, lr}
    mov r10, r0
    ldr r11, =boxes
    mov r9, #14
1:
    ldmia r11!, {r1, r2, r5, r6}    @ x, y, colour held, bit
    mov r6, r10, lsr r6
    tst r6, #1
    ldreq r5, =GREY
    ldr r0, =top_fb
    ldr r0, [r0]
    mov r3, #24
    mov r4, #24
    bl rect
    subs r9, r9, #1
    bne 1b
    pop {r4-r11, pc}

@ A stick's dial on the top screen, 81 x 81 around its centre: the dot (radius 4, d^2 <= 16)
@ over the ring (38^2 <= d^2 <= 39.5^2) and the centre mark (d^2 <= 2), black elsewhere.
@ In: r0, r1 = the centre, r2, r3 = the stick (y up; +-154 is the Circle Pad's full travel in
@ HID, the C-stick's 156 in ir:rst is kept at 154), r4 = the dot's colour, r5 = the ring's colour.
dial:
    push {r4-r11, lr}
    ldr r12, =154           @ the stick kept inside its travel
    cmp r2, r12
    movgt r2, r12
    cmn r2, r12
    rsblt r2, r12, #0
    cmp r3, r12
    movgt r3, r12
    cmn r3, r12
    rsblt r3, r12, #0
    ldr r12, =15320         @ 36 / 154 in 1/65536
    mul r2, r12, r2
    mov r2, r2, asr #16
    mul r3, r12, r3
    mov r3, r3, asr #16
    rsb r3, r3, #0          @ the screen's y goes down
    mov r12, r5             @ the ring's colour
    sub r5, r0, #40         @ the first column's x
    sub r6, r1, #40         @ the first row's y
    rsb r6, r6, #239
    mov r7, #240
    mla r7, r5, r7, r6
    ldr r0, =top_fb
    ldr r0, [r0]
    add r0, r0, r7, lsl #1
    ldr r10, =1444          @ 38^2
    ldr r11, =1560          @ 39.5^2
    mvn r5, #39             @ dx = -40
3:
    mov r1, r0
    mvn r6, #39             @ dy = -40
4:
    sub r7, r5, r2          @ the dot?
    mul r8, r7, r7
    sub r7, r6, r3
    mla r8, r7, r7, r8
    cmp r8, #16
    movle r9, r4
    ble 6f
    mul r8, r5, r5          @ the ring?
    mla r8, r6, r6, r8
    cmp r8, r10
    blt 5f
    cmp r8, r11
    movle r9, r12
    movgt r9, #0
    b 6f
5:
    cmp r8, #2              @ the centre mark?
    ldrle r9, =GREY
    movgt r9, #0
6:
    strh r9, [r1], #-2
    add r6, r6, #1
    cmp r6, #40
    ble 4b
    add r0, r0, #480
    add r5, r5, #1
    cmp r5, #40
    ble 3b
    pop {r4-r11, pc}

@ A square dot on the bottom screen, kept inside it. In: r0 = x, r1 = y of its centre,
@ r2 = its side (odd), r3 = colour.
dot:
    push {r4, r5, lr}
    mov r5, r3
    mov r4, r2, lsr #1
    subs r0, r0, r4
    movmi r0, #0
    subs r1, r1, r4
    movmi r1, #0
    rsb r4, r2, #320
    cmp r0, r4
    movgt r0, r4
    rsb r4, r2, #240
    cmp r1, r4
    movgt r1, r4
    mov r3, r2
    mov r4, r2
    mov r2, r1
    mov r1, r0
    ldr r0, =bottom_fb
    ldr r0, [r0]
    bl rect
    pop {r4, r5, pc}

@ The stylus on the bottom screen: HID's latest touch entry (index at 0xB8, 8 entries of 8 bytes
@ at 0xC8: x, y in pixels, then the pen's state, bits 0-6, 0 = up).
stylus:
    push {r4-r11, lr}
    ldr r11, =pen
    ldr r0, =HID_MEM
    ldr r1, [r0, #0xB8]
    and r1, r1, #7
    add r0, r0, #0xC8
    add r0, r0, r1, lsl #3
    ldrh r6, [r0]
    ldrh r7, [r0, #2]
    ldr r8, [r0, #4]
    tst r8, #0x7F
    beq pen_up
    @ the pen is down: when it went down, where it is
    ldr r0, [r11]
    cmp r0, #0
    bne 1f
    svc 0x28                @ svcGetSystemTick: r0 low, r1 high
    str r0, [r11, #4]
    str r1, [r11, #8]
    mov r0, #1
    str r0, [r11]
1:
    ldr r0, =319
    cmp r6, r0
    movhi r6, r0
    cmp r7, #239
    movhi r7, #239
    str r6, [r11, #12]
    str r7, [r11, #16]
    mov r0, r6
    mov r1, r7
    mov r2, #5
    ldr r3, =WHITE          @ the trail
    bl dot
    mov r0, #205            @ red = x / 10 (x * 205 / 2048 for x < 320)
    mul r0, r6, r0
    mov r0, r0, lsr #11
    mov r10, r0, lsl #11
    mov r0, r7, lsr #2      @ green = y / 4
    orr r10, r10, r0, lsl #5
    orr r10, r10, #16       @ blue = 16
    b readout
pen_up:
    ldr r10, =BLUE
    ldr r0, [r11]
    cmp r0, #0
    beq readout
    mov r0, #0
    str r0, [r11]
    svc 0x28                @ how long it was down
    ldr r2, [r11, #4]
    ldr r3, [r11, #8]
    subs r0, r0, r2
    sbc r1, r1, r3
    cmp r1, #0
    bne readout
    ldr r2, =TAP_TICKS
    cmp r0, r2
    bhi readout
    ldr r0, =bottom_fb      @ a tap: the trail cleared, one dot left
    ldr r0, [r0]
    ldr r1, =38400
    mov r2, #0
    bl fill
    ldr r0, [r11, #12]
    ldr r1, [r11, #16]
    mov r2, #9
    ldr r3, =YELLOW
    bl dot
readout:
    ldr r0, =bottom_fb
    ldr r0, [r0]
    mov r1, #0
    mov r2, #0
    mov r3, #10
    mov r4, #10
    mov r5, r10
    bl rect
    pop {r4-r11, pc}

.ltorg

.section .rodata
.balign 4
name_srv: .asciz "srv:"
.balign 4
name_gsp: .ascii "gsp::Gpu"
name_hid: .ascii "hid:USER"
name_rst: .ascii "ir:rst\0\0"

@ x, y of the box's top left corner, its colour while held (RGB565), the bit it follows.
.balign 4
boxes:
    .word 8,   8,   0x0614, 14      @ ZL      teal
    .word 40,  8,   0x051F, 9       @ L       sky blue
    .word 336, 8,   0xA11A, 8       @ R       purple
    .word 368, 8,   0xFB1C, 15      @ ZR      pink
    .word 60,  148, 0x001F, 6       @ Up      blue
    .word 60,  204, 0xF81F, 7       @ Down    magenta
    .word 32,  176, 0xFC00, 5       @ Left    orange
    .word 88,  176, 0xFFFF, 4       @ Right   white
    .word 164, 204, 0x07FF, 2       @ Select  cyan
    .word 212, 204, 0x07E0, 3       @ Start   green
    .word 316, 204, 0xFFE0, 1       @ B       yellow
    .word 344, 176, 0xF800, 0       @ A       red
    .word 316, 148, 0xFE10, 10      @ X       peach
    .word 288, 176, 0x67F4, 11      @ Y       mint

.data
.balign 4
srv_handle: .word 0
gsp_handle: .word 0
top_fb:     .word 0
bottom_fb:  .word 0
rst_ok:     .word 0
@ The pen: down (0 / 1), the tick it went down (low, high), the last point (x, y).
pen:        .word 0, 0, 0, 0, 0
