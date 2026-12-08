"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sym = exports.c = void 0;
exports.tone = tone;
exports.stripAnsi = stripAnsi;
exports.width = width;
exports.padEnd = padEnd;
exports.padStart = padStart;
exports.truncate = truncate;
exports.termWidth = termWidth;
exports.badge = badge;
exports.pill = pill;
exports.cmd = cmd;
exports.link = link;
exports.none = none;
exports.yesNo = yesNo;
exports.progressBar = progressBar;
exports.normalizeSeverity = normalizeSeverity;
exports.severityBadge = severityBadge;
exports.severityText = severityText;
exports.scoreText = scoreText;
exports.statusText = statusText;
exports.relativeTime = relativeTime;
exports.shortDate = shortDate;
exports.duration = duration;
exports.title = title;
exports.section = section;
exports.kv = kv;
exports.table = table;
exports.box = box;
exports.nextSteps = nextSteps;
exports.print = print;
exports.success = success;
exports.step = step;
exports.note = note;
exports.spinner = spinner;
exports.withSpinner = withSpinner;
exports.wrap = wrap;
const output_1 = require("./output");
function colorDepth() {
    if (!(0, output_1.outputOptions)().color)
        return 0;
    const force = process.env.FORCE_COLOR;
    if (force === '3')
        return 16_777_216;
    if (force === '2')
        return 256;
    const { COLORTERM, TERM, TERM_PROGRAM, WT_SESSION } = process.env;
    if (COLORTERM === 'truecolor' || COLORTERM === '24bit')
        return 16_777_216;
    if (WT_SESSION || TERM_PROGRAM === 'iTerm.app' || TERM_PROGRAM === 'vscode' || TERM_PROGRAM === 'WarpTerminal') {
        return 16_777_216;
    }
    if (TERM && /256/.test(TERM))
        return 256;
    return 16;
}
function hexToRgb(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbTo256([r, g, b]) {
    if (r === g && g === b) {
        if (r < 8)
            return 16;
        if (r > 248)
            return 231;
        return Math.round(((r - 8) / 247) * 24) + 232;
    }
    const q = (v) => Math.round((v / 255) * 5);
    return 16 + 36 * q(r) + 6 * q(g) + q(b);
}
function fg(hex, fallback16) {
    return (s) => {
        const depth = colorDepth();
        if (depth === 0)
            return s;
        if (depth === 16_777_216) {
            const [r, g, b] = hexToRgb(hex);
            return `\x1b[38;2;${r};${g};${b}m${s}\x1b[39m`;
        }
        if (depth === 256)
            return `\x1b[38;5;${rgbTo256(hexToRgb(hex))}m${s}\x1b[39m`;
        return `\x1b[${fallback16}m${s}\x1b[39m`;
    };
}
function bg(hex, fallback16) {
    return (s) => {
        const depth = colorDepth();
        if (depth === 0)
            return s;
        if (depth === 16_777_216) {
            const [r, g, b] = hexToRgb(hex);
            return `\x1b[48;2;${r};${g};${b}m${s}\x1b[49m`;
        }
        if (depth === 256)
            return `\x1b[48;5;${rgbTo256(hexToRgb(hex))}m${s}\x1b[49m`;
        return `\x1b[${fallback16}m${s}\x1b[49m`;
    };
}
function sgr(open, close) {
    return (s) => (colorDepth() === 0 ? s : `\x1b[${open}m${s}\x1b[${close}m`);
}
/* ── tokens ───────────────────────────────────────────────────────────────── */
exports.c = {
    bold: sgr(1, 22),
    dim: sgr(2, 22),
    italic: sgr(3, 23),
    underline: sgr(4, 24),
    /** Brand blue, lifted for dark backgrounds. Commands, links, identifiers. */
    brand: fg('#7b93ff', 94),
    /** Brand orange. The one thing on screen we want the eye to land on. */
    accent: fg('#ed6426', 33),
    success: fg('#3fb950', 32),
    warning: fg('#e3b341', 33),
    danger: fg('#ff4d79', 31),
    info: fg('#58a6ff', 36),
    /** Secondary text: labels, timestamps, explanations. */
    muted: fg('#8b949e', 90),
    /** Tertiary text: rules, separators, placeholders. */
    faint: fg('#5a626b', 90),
};
const TONE_BG = {
    brand: { bg: bg('#2b3fb8', 44), fg: fg('#ffffff', 97) },
    accent: { bg: bg('#ed6426', 43), fg: fg('#1a0a02', 30) },
    success: { bg: bg('#1f7a35', 42), fg: fg('#ffffff', 97) },
    warning: { bg: bg('#c9a227', 43), fg: fg('#1a1400', 30) },
    danger: { bg: bg('#c4133f', 41), fg: fg('#ffffff', 97) },
    info: { bg: bg('#1f5fae', 46), fg: fg('#ffffff', 97) },
    muted: { bg: bg('#3a3f45', 100), fg: fg('#e6e6e6', 97) },
};
function tone(t) {
    return exports.c[t];
}
/* ── symbols ──────────────────────────────────────────────────────────────── */
/**
 * Unicode where the terminal can draw it, ASCII where it cannot. Legacy Windows
 * consoles (conhost without Windows Terminal) render these as boxes.
 */
function unicodeSupported() {
    if (process.platform !== 'win32')
        return process.env.TERM !== 'linux';
    return !!process.env.WT_SESSION || process.env.TERM_PROGRAM === 'vscode' || !!process.env.TERMINUS_SUBLIME;
}
const UNI = unicodeSupported();
exports.sym = {
    tick: UNI ? '✔' : '√',
    cross: UNI ? '✖' : 'x',
    warn: UNI ? '▲' : '!',
    info: UNI ? '●' : 'i',
    dot: UNI ? '•' : '*',
    pointer: UNI ? '›' : '>',
    arrow: UNI ? '→' : '->',
    question: '?',
    line: UNI ? '─' : '-',
    vline: UNI ? '│' : '|',
    corner: UNI ? '└' : '`',
    tee: UNI ? '├' : '|',
    bar: UNI ? '█' : '#',
    barEmpty: UNI ? '░' : '.',
    pending: UNI ? '◌' : 'o',
    running: UNI ? '◐' : '~',
    shield: UNI ? '◆' : '*',
};
/* ── measuring ────────────────────────────────────────────────────────────── */
// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1b\[[0-9;]*m|\x1b\]8;;[^\x07]*\x07/g;
function stripAnsi(s) {
    return s.replace(ANSI_RE, '');
}
/** Printed width of a string: ANSI codes are zero-width, wide glyphs are two. */
function width(s) {
    let w = 0;
    for (const ch of stripAnsi(s)) {
        const cp = ch.codePointAt(0);
        // Combining marks and variation selectors take no column.
        if ((cp >= 0x300 && cp <= 0x36f) || (cp >= 0xfe00 && cp <= 0xfe0f) || cp === 0x200d)
            continue;
        // CJK, fullwidth forms and emoji take two.
        if ((cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) ||
            (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0x1f300 && cp <= 0x1faff)) {
            w += 2;
            continue;
        }
        w += 1;
    }
    return w;
}
function padEnd(s, w) {
    return s + ' '.repeat(Math.max(0, w - width(s)));
}
function padStart(s, w) {
    return ' '.repeat(Math.max(0, w - width(s))) + s;
}
/** Truncate to a printed width with an ellipsis. Drops colour on the cut string. */
function truncate(s, w) {
    if (width(s) <= w)
        return s;
    if (w <= 1)
        return '…'.slice(0, w);
    let out = '';
    for (const ch of stripAnsi(s)) {
        if (width(out + ch) > w - 1)
            break;
        out += ch;
    }
    return `${out}…`;
}
/** Terminal columns for layout decisions, clamped so a huge window stays readable. */
function termWidth(max = 110) {
    const cols = process.stdout.columns || process.stderr.columns || Number(process.env.COLUMNS) || 80;
    return Math.max(40, Math.min(cols, max));
}
/* ── inline elements ──────────────────────────────────────────────────────── */
/** A solid pill: ` CRITICAL `. For states that must be scannable in a list. */
function badge(text, t) {
    if (colorDepth() === 0)
        return `[${text}]`;
    const style = TONE_BG[t];
    return exports.c.bold(style.bg(style.fg(` ${text} `)));
}
/** A coloured dot and label: `● running`. Lighter than a badge. */
function pill(text, t) {
    return `${tone(t)(exports.sym.info)} ${tone(t)(text)}`;
}
/** A command the user can copy. Brand coloured, with a prompt glyph when shown alone. */
function cmd(command) {
    return exports.c.brand(command);
}
/**
 * A clickable link where the terminal supports OSC 8 hyperlinks, plain text
 * elsewhere. The URL is always printed in full: hiding it behind a label breaks
 * copy/paste in terminals that do not support the escape.
 */
function link(url) {
    const painted = exports.c.underline(exports.c.brand(url));
    if (colorDepth() === 0)
        return url;
    const supported = !!process.env.WT_SESSION || ['iTerm.app', 'vscode', 'WezTerm', 'WarpTerminal', 'ghostty'].includes(process.env.TERM_PROGRAM ?? '') ||
        !!process.env.VTE_VERSION || process.env.TERM === 'xterm-kitty';
    return supported ? `\x1b]8;;${url}\x07${painted}\x1b]8;;\x07` : painted;
}
/** Placeholder for an empty value, so a blank never looks like a rendering bug. */
function none(text = 'not set') {
    return exports.c.faint(`— ${text}`);
}
/** yes/no with meaning: `goodWhenTrue` decides which answer is the healthy one. */
function yesNo(value, opts = {}) {
    const good = opts.goodWhenTrue ?? true;
    const yes = opts.yes ?? 'yes';
    const no = opts.no ?? 'no';
    if (value)
        return good ? `${exports.c.success(exports.sym.tick)} ${yes}` : `${exports.c.warning(exports.sym.warn)} ${yes}`;
    return good ? `${exports.c.warning(exports.sym.cross)} ${no}` : `${exports.c.muted(exports.sym.dot)} ${no}`;
}
/** A horizontal progress bar: `████████░░░░ 64%`. */
function progressBar(ratio, barWidth = 24, t = 'brand') {
    const r = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
    const filled = Math.round(r * barWidth);
    return `${tone(t)(exports.sym.bar.repeat(filled))}${exports.c.faint(exports.sym.barEmpty.repeat(barWidth - filled))} ${exports.c.bold(`${Math.round(r * 100)}%`)}`;
}
const SEVERITY_TONE = {
    critical: 'danger',
    high: 'accent',
    medium: 'warning',
    low: 'info',
    info: 'muted',
};
function normalizeSeverity(raw) {
    const s = String(raw ?? '').toLowerCase();
    if (s === 'critical' || s === 'high' || s === 'medium' || s === 'low')
        return s;
    if (s === 'moderate')
        return 'medium';
    return 'info';
}
/** `CRITICAL` as a solid badge, padded so a column of them lines up. */
function severityBadge(raw) {
    const s = normalizeSeverity(raw);
    const label = s.toUpperCase().padEnd(8);
    return badge(label, SEVERITY_TONE[s]);
}
/** Severity as coloured text, for inline use. */
function severityText(raw) {
    const s = normalizeSeverity(raw);
    return tone(SEVERITY_TONE[s])(s);
}
/** A 0-100 security score coloured by band. */
function scoreText(score) {
    if (score === null || score === undefined || !Number.isFinite(score))
        return none('no score');
    const t = score >= 80 ? 'success' : score >= 60 ? 'warning' : 'danger';
    return tone(t)(exports.c.bold(String(Math.round(score))));
}
const STATUS_TONE = {
    complete: 'success', completed: 'success', done: 'success', verified: 'success', active: 'success', ok: 'success',
    running: 'info', scanning: 'info', in_progress: 'info', processing: 'info',
    queued: 'muted', pending: 'warning', waiting: 'muted', scheduled: 'muted', unverified: 'warning',
    failed: 'danger', error: 'danger', blocked: 'danger', expired: 'danger', revoked: 'danger',
    cancelled: 'muted', canceled: 'muted', paused: 'warning',
};
/** A lifecycle state as a coloured dot + label: `● running`. */
function statusText(raw) {
    const s = String(raw ?? 'unknown');
    return pill(s.replace(/_/g, ' '), STATUS_TONE[s.toLowerCase()] ?? 'muted');
}
/* ── time ─────────────────────────────────────────────────────────────────── */
/** `3m ago`, `in 2d`, `just now`. Pair with the absolute date where it matters. */
function relativeTime(input, now = Date.now()) {
    if (input === null || input === undefined || input === '')
        return none('never');
    const t = new Date(input).getTime();
    if (!Number.isFinite(t))
        return String(input);
    const diff = Math.round((t - now) / 1000);
    const abs = Math.abs(diff);
    if (abs < 45)
        return 'just now';
    // [seconds per unit, label], largest first; the first unit that fits wins.
    const units = [[31_557_600, 'y'], [2_629_800, 'mo'], [604_800, 'w'], [86_400, 'd'], [3600, 'h'], [60, 'm'], [1, 's']];
    const [size, unit] = units.find(([s]) => abs >= s);
    const value = Math.floor(abs / size);
    return diff < 0 ? `${value}${unit} ago` : `in ${value}${unit}`;
}
/** `Sep 15, 2026 14:02` in the user's locale-independent short form. */
function shortDate(input) {
    if (input === null || input === undefined || input === '')
        return none('never');
    const d = new Date(input);
    if (!Number.isFinite(d.getTime()))
        return String(input);
    const month = d.toLocaleString('en-US', { month: 'short' });
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${month} ${d.getDate()}, ${d.getFullYear()} ${hh}:${mm}`;
}
/** `42s`, `3m 05s`, `1h 12m`. */
function duration(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60)
        return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60)
        return `${m}m ${String(s % 60).padStart(2, '0')}s`;
    return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}
/* ── blocks (return strings) ──────────────────────────────────────────────── */
/**
 * The title block a command opens with:
 *
 *   ◆ Scan 1042  ● complete
 *     example.com · standard · 6m 12s
 */
function title(text, opts = {}) {
    const icon = opts.icon ?? exports.c.accent(exports.sym.shield);
    const head = `${icon} ${exports.c.bold(text)}${opts.meta ? `  ${opts.meta}` : ''}`;
    return opts.subtitle ? `${head}\n  ${exports.c.muted(opts.subtitle)}` : head;
}
/** A section label with a trailing rule: `Findings ───────────`. */
function section(label, opts = {}) {
    const text = opts.count === undefined ? exports.c.bold(label) : `${exports.c.bold(label)} ${exports.c.muted(`(${opts.count})`)}`;
    const total = opts.ruleWidth ?? Math.min(termWidth(), 72);
    const rule = Math.max(3, total - width(text) - 1);
    return `${text} ${exports.c.faint(exports.sym.line.repeat(rule))}`;
}
/** Aligned label/value rows. Labels muted, values untouched. Indented two spaces. */
function kv(rows, opts = {}) {
    const real = rows.filter((r) => !!r);
    const indent = ' '.repeat(opts.indent ?? 2);
    const w = real.reduce((m, [k]) => Math.max(m, width(k)), 0);
    return real.map(([k, v]) => `${indent}${exports.c.muted(padEnd(k, w))}   ${v}`).join('\n');
}
/**
 * A borderless table with a muted header and a faint rule under it.
 * Shrinkable columns give up width first when the terminal is narrow, so the
 * identifiers people copy (ids, statuses) are never the thing truncated.
 */
function table(rows, columns, opts = {}) {
    const indent = ' '.repeat(opts.indent ?? 2);
    const gap = ' '.repeat(opts.gap ?? 3);
    const cells = rows.map((r) => columns.map((col) => col.value(r) ?? ''));
    const widths = columns.map((col, i) => Math.max(width(col.header), ...cells.map((row) => width(row[i]))));
    const available = termWidth(160) - indent.length - gap.length * (columns.length - 1);
    let overflow = widths.reduce((a, b) => a + b, 0) - available;
    if (overflow > 0) {
        for (let i = columns.length - 1; i >= 0 && overflow > 0; i--) {
            if (!columns[i].shrink)
                continue;
            const floor = Math.max(columns[i].minWidth ?? 8, width(columns[i].header));
            const give = Math.min(overflow, widths[i] - floor);
            if (give > 0) {
                widths[i] -= give;
                overflow -= give;
            }
        }
    }
    const fit = (text, i) => {
        const t = width(text) > widths[i] ? truncate(text, widths[i]) : text;
        return columns[i].align === 'right' ? padStart(t, widths[i]) : padEnd(t, widths[i]);
    };
    const trimEnd = (line) => line.replace(/\s+$/, '');
    const header = trimEnd(indent + columns.map((col, i) => exports.c.muted(fit(col.header.toUpperCase(), i))).join(gap));
    const rule = indent + exports.c.faint(exports.sym.line.repeat(widths.reduce((a, b) => a + b, 0) + gap.length * (columns.length - 1)));
    const body = cells.map((row) => trimEnd(indent + row.map((cell, i) => fit(cell, i)).join(gap)));
    return [header, rule, ...body].join('\n');
}
/**
 * A rounded box, for the one message on screen that must not be missed:
 * a secret shown once, a DNS record to copy, a blocked action.
 */
function box(lines, opts = {}) {
    const t = tone(opts.tone ?? 'muted');
    const pad = ' '.repeat(opts.padding ?? 1);
    const inner = Math.max(...lines.map(width), opts.title ? width(opts.title) + 2 : 0) + pad.length * 2;
    const [tl, tr, bl, br, h, v] = UNI ? ['╭', '╮', '╰', '╯', '─', '│'] : ['+', '+', '+', '+', '-', '|'];
    const top = opts.title
        ? `${t(tl + h)} ${exports.c.bold(opts.title)} ${t(h.repeat(Math.max(0, inner - width(opts.title) - 3)) + tr)}`
        : t(tl + h.repeat(inner) + tr);
    const body = lines.map((line) => `${t(v)}${pad}${padEnd(line, inner - pad.length * 2)}${pad}${t(v)}`);
    return [top, ...body, t(bl + h.repeat(inner) + br)].map((l) => `  ${l}`).join('\n');
}
/**
 * "What to do next" — the footer most commands end with.
 *
 *   Next
 *   › hackerme scan watch 1042      follow progress
 */
function nextSteps(steps, label = 'Next') {
    if (!steps.length)
        return '';
    const pairs = steps.map((s) => (typeof s === 'string' ? [s, ''] : s));
    const w = pairs.reduce((m, [command]) => Math.max(m, width(command)), 0);
    const lines = pairs.map(([command, why]) => `  ${exports.c.accent(exports.sym.pointer)} ${padEnd(cmd(command), why ? w : 0)}${why ? `   ${exports.c.muted(why)}` : ''}`.replace(/\s+$/, ''));
    return `${exports.c.bold(label)}\n${lines.join('\n')}`;
}
/* ── printing (stdout for results, stderr for chatter) ────────────────────── */
/** Print a result block to stdout. Only call from the human branch of `ok()`. */
function print(...blocks) {
    const text = blocks
        .filter((b) => typeof b === 'string')
        .join('\n')
        /* A block that renders to nothing - `kv([])` when every row was conditional
           and none applied - would otherwise leave a second blank line behind,
           which reads as a missing section rather than as spacing. */
        .replace(/\n{3,}/g, '\n\n');
    process.stdout.write(`${text}\n`);
}
function chatter() {
    const o = (0, output_1.outputOptions)();
    return !o.json && !o.quiet;
}
/** `✔ Signed in as you@example.com` on stderr. */
function success(message) {
    if (!chatter())
        return;
    process.stderr.write(`${exports.c.success(exports.sym.tick)} ${message}\n`);
}
/** `● Sending a code to +972…` on stderr. */
function step(message) {
    if (!chatter())
        return;
    process.stderr.write(`${exports.c.brand(exports.sym.info)} ${message}\n`);
}
/** A muted aside on stderr. */
function note(message) {
    if (!chatter())
        return;
    process.stderr.write(`${exports.c.muted(message)}\n`);
}
const FRAMES = UNI ? ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'] : ['-', '\\', '|', '/'];
/**
 * An activity indicator on stderr for anything that makes the user wait.
 *
 * Animates only on an interactive stderr with colour; elsewhere it prints the
 * final line once (so a transcript still shows what happened) and nothing in
 * JSON mode. Always `succeed`/`fail`/`stop` it - including in a finally - or the
 * cursor stays hidden.
 */
function spinner(message) {
    const o = (0, output_1.outputOptions)();
    const silent = o.json || o.quiet;
    const animate = !silent && !!process.stderr.isTTY && colorDepth() !== 0;
    let current = message;
    let frame = 0;
    let timer;
    let done = false;
    const render = () => {
        process.stderr.write(`\r\x1b[2K${exports.c.brand(FRAMES[frame = (frame + 1) % FRAMES.length])} ${current}`);
    };
    const restoreCursor = () => process.stderr.write('\x1b[?25h');
    if (animate) {
        process.stderr.write('\x1b[?25l');
        process.once('exit', restoreCursor);
        render();
        timer = setInterval(render, 80);
        timer.unref();
    }
    const finish = (mark, final) => {
        if (done)
            return;
        done = true;
        if (timer)
            clearInterval(timer);
        if (animate) {
            process.stderr.write('\r\x1b[2K');
            restoreCursor();
            process.removeListener('exit', restoreCursor);
        }
        if (!silent && mark)
            process.stderr.write(`${mark} ${final ?? current}\n`);
    };
    return {
        text(next) {
            current = next;
            if (animate && !done)
                render();
        },
        succeed: (final) => finish(exports.c.success(exports.sym.tick), final),
        fail: (final) => finish(exports.c.danger(exports.sym.cross), final),
        warn: (final) => finish(exports.c.warning(exports.sym.warn), final),
        stop: () => finish(''),
    };
}
/** Run `work` under a spinner; succeed/fail it automatically. */
async function withSpinner(message, work, done) {
    const s = spinner(message);
    try {
        const result = await work(s);
        s.succeed(typeof done === 'function' ? done(result) : done);
        return result;
    }
    catch (err) {
        s.stop();
        throw err;
    }
}
/**
 * Greedy word wrap on printed width. A word longer than the line (a URL, a
 * token) gets a line of its own rather than being broken, since a broken URL
 * cannot be copied.
 */
function wrap(text, max) {
    const lines = [];
    for (const paragraph of String(text).split('\n')) {
        let line = '';
        for (const word of paragraph.split(/\s+/).filter(Boolean)) {
            if (line && width(line) + 1 + width(word) > max) {
                lines.push(line);
                line = word;
            }
            else {
                line = line ? `${line} ${word}` : word;
            }
        }
        lines.push(line);
    }
    return lines;
}
//# sourceMappingURL=ui.js.map