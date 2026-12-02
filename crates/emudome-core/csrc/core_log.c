/*
 * EmuDome: the libretro log callback (Trello #159). GPL-3.0-or-later.
 *
 * libretro's logger is variadic C (`retro_log_printf_t`: level, fmt, ...), which stable Rust can
 * call but not define. This shim is that function: it formats the core's line with vsnprintf
 * into a fixed buffer on its own stack (no allocation), cuts a line too long for it and ends it
 * with " [...]" (never inside a UTF-8 character), strips the trailing newline, and hands the
 * finished text to Rust (`emudome_core_log_line`, src/callbacks.rs), which logs it at the core's
 * level. Built by build.rs with the target's C compiler.
 */

#include <stdarg.h>
#include <stddef.h>
#include <stdio.h>
#include <string.h>

/* The longest line handed over is LINE_BUFFER - 1 bytes: callbacks.rs's LOG_LINE_MAX. */
#define LINE_BUFFER 1024

static const char CUT_MARKER[] = " [...]";

/* In Rust (src/callbacks.rs). */
void emudome_core_log_line(unsigned level, const char *text);

/* The line of `fmt` and its arguments into `buf` (`cap` bytes, always ended with a NUL). */
static void format_line(char *buf, size_t cap, const char *fmt, va_list ap) {
    int wanted;
    size_t len;
    if (cap == 0) {
        return;
    }
    wanted = vsnprintf(buf, cap, fmt, ap);
    if (wanted < 0) {
        /* A format the C library refuses: the format string as it is. */
        size_t fmt_len = strlen(fmt);
        len = fmt_len < cap ? fmt_len : cap - 1;
        memcpy(buf, fmt, len);
        buf[len] = '\0';
        wanted = fmt_len < cap ? (int)fmt_len : (int)cap;
    }
    len = strlen(buf);
    if ((size_t)wanted >= cap && cap > sizeof CUT_MARKER) {
        /* Cut: the marker (with its NUL) takes the buffer's last bytes, moved back to the start
           of a UTF-8 character when the cut falls inside one. */
        size_t keep = cap - sizeof CUT_MARKER;
        while (keep > 0 && ((unsigned char)buf[keep] & 0xC0) == 0x80) {
            keep--;
        }
        memcpy(buf + keep, CUT_MARKER, sizeof CUT_MARKER);
        len = keep + sizeof CUT_MARKER - 1;
    }
    while (len > 0 && (buf[len - 1] == '\n' || buf[len - 1] == '\r')) {
        buf[--len] = '\0';
    }
}

/* The logger handed to the cores (GET_LOG_INTERFACE). */
void emudome_core_log(unsigned level, const char *fmt, ...) {
    char buf[LINE_BUFFER];
    va_list ap;
    if (fmt == NULL) {
        return;
    }
    va_start(ap, fmt);
    format_line(buf, sizeof buf, fmt, ap);
    va_end(ap);
    emudome_core_log_line(level, buf);
}

/* The formatting alone, into the caller's buffer: for the tests (src/callbacks.rs). */
void emudome_core_log_format(char *buf, size_t cap, const char *fmt, ...) {
    va_list ap;
    if (buf == NULL || fmt == NULL) {
        return;
    }
    va_start(ap, fmt);
    format_line(buf, cap, fmt, ap);
    va_end(ap);
}
