"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cyan = exports.yellow = exports.green = exports.red = exports.dim = exports.bold = void 0;
exports.configureOutput = configureOutput;
exports.outputOptions = outputOptions;
exports.initialOutputOptions = initialOutputOptions;
exports.colorAllowed = colorAllowed;
exports.info = info;
exports.warn = warn;
exports.warnOnce = warnOnce;
exports.ok = ok;
exports.fail = fail;
exports.keyValue = keyValue;
const ui_1 = require("./ui");
let opts = { json: false, color: true, quiet: false };
function configureOutput(next) {
    opts = next;
}
function outputOptions() {
    return opts;
}
/**
 * Output settings derived straight from argv, for the window before commander
 * has parsed anything.
 *
 * Something has to render a failure that happens during bootstrap - an
 * unparseable config file, an unhandled rejection - and at that moment the
 * parsed flags do not exist yet. Without this, those failures print human text
 * even under --json, which breaks the contract exactly when a caller is least
 * able to cope. The preAction hook replaces these with the authoritative values
 * as soon as parsing succeeds.
 */
function initialOutputOptions(argv = process.argv) {
    const has = (flag) => argv.includes(flag);
    return {
        json: has('--human') ? false : has('--json') || !process.stdout.isTTY,
        color: colorAllowed(!has('--no-color')),
        quiet: has('--quiet') || has('-q'),
    };
}
/**
 * Whether colour is on. `--no-color` and NO_COLOR always win; FORCE_COLOR turns
 * it on without a terminal (for previews, CI logs that render ANSI, and
 * screenshots); otherwise it follows whether a person is watching stderr.
 */
function colorAllowed(flagAllows) {
    if (!flagAllows || process.env.NO_COLOR)
        return false;
    const force = process.env.FORCE_COLOR;
    if (force !== undefined && force !== '')
        return force !== '0' && force !== 'false';
    return !!process.stderr.isTTY;
}
/* Legacy colour helpers, kept so every command keeps compiling. They now draw
   from the design-system palette in ./ui - new code should import `c` from there. */
const bold = (s) => ui_1.c.bold(s);
exports.bold = bold;
const dim = (s) => ui_1.c.muted(s);
exports.dim = dim;
const red = (s) => ui_1.c.danger(s);
exports.red = red;
const green = (s) => ui_1.c.success(s);
exports.green = green;
const yellow = (s) => ui_1.c.warning(s);
exports.yellow = yellow;
const cyan = (s) => ui_1.c.brand(s);
exports.cyan = cyan;
/** Informational line. Suppressed by --quiet. Always stderr. */
function info(message) {
    if (opts.quiet || opts.json)
        return;
    process.stderr.write(`${message}\n`);
}
/** Warning. Survives --quiet (a warning nobody sees is not a warning). Always stderr. */
function warn(message) {
    process.stderr.write(`${ui_1.c.warning(`${ui_1.sym.warn} warning`)} ${message}\n`);
}
const warnedKeys = new Set();
/**
 * Warn at most once per key for the life of the process.
 *
 * The credential store is read several times in a single command (resolve the
 * session, then write the refreshed copy back), and a file-permissions warning
 * repeated on each read reads like several distinct problems.
 */
function warnOnce(key, message) {
    if (warnedKeys.has(key))
        return;
    warnedKeys.add(key);
    warn(message);
}
/** Success. `data` is the machine payload; `human` renders the same thing for a person. */
function ok(data, human) {
    if (opts.json) {
        process.stdout.write(`${JSON.stringify({ ok: true, data }, null, 2)}\n`);
        return;
    }
    if (human)
        human();
    else if (data !== undefined && !opts.quiet) {
        process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    }
}
/**
 * Render a failure and return the exit code. Never exits by itself — the caller
 * decides, which keeps this usable from tests.
 */
function fail(err) {
    const payload = err.toPayload();
    if (opts.json) {
        process.stdout.write(`${JSON.stringify({ ok: false, error: payload }, null, 2)}\n`);
        return err.exitCode;
    }
    const out = [`${ui_1.c.danger(ui_1.c.bold(`${ui_1.sym.cross} ${payload.message}`))}`];
    // Surface the fields that tell a person what to actually do.
    const d = payload.details ?? {};
    const rows = [];
    if (typeof d.retry_after_seconds === 'number')
        rows.push(['Retry in', `${d.retry_after_seconds}s`]);
    if (Array.isArray(d.unmet) && d.unmet.length)
        rows.push(['Still needed', d.unmet.join(', ')]);
    if (typeof d.tokens_needed === 'number') {
        rows.push(['Tokens', `need ${ui_1.c.bold(String(d.tokens_needed))}, have ${d.tokens_available ?? '?'}`]);
    }
    if (payload.code && !payload.code.startsWith('HTTP_'))
        rows.push(['Code', ui_1.c.faint(payload.code)]);
    if (rows.length)
        out.push((0, ui_1.kv)(rows));
    if (payload.next?.length) {
        out.push('', ui_1.c.bold('Try'));
        for (const next of payload.next)
            out.push(`  ${ui_1.c.accent(ui_1.sym.pointer)} ${(0, ui_1.cmd)(next)}`);
    }
    process.stderr.write(`\n${out.join('\n')}\n\n`);
    return err.exitCode;
}
/** Aligned key/value block for human output. Prefer `kv` from ./ui in new code. */
function keyValue(rows) {
    process.stdout.write(`${(0, ui_1.kv)(rows)}\n`);
}
//# sourceMappingURL=output.js.map