"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isInteractive = isInteractive;
exports.promptText = promptText;
exports.promptSecret = promptSecret;
exports.readStdin = readStdin;
exports.resolveSecret = resolveSecret;
exports.confirm = confirm;
exports.promptSelect = promptSelect;
const node_readline_1 = __importDefault(require("node:readline"));
const errors_1 = require("./errors");
const ui_1 = require("./ui");
/*
 * Interactive input.
 *
 * Prompts are written to stderr and read from the TTY, so they never mix with
 * machine output on stdout.
 *
 * There is deliberately no --password flag anywhere in this CLI. Process
 * arguments are visible to every other process on the machine via `ps`, land in
 * shell history, and - the reason that matters here - are echoed verbatim into
 * an AI agent's transcript and sent to the model provider. A password reaches
 * this process by TTY prompt or by stdin, and by nothing else.
 */
// Built numerically so this file stays pure ASCII on disk.
const CTRL_C = String.fromCharCode(3);
const CTRL_D = String.fromCharCode(4);
// POSIX terminals send DEL (127) for Backspace; the Windows console sends BS
// (8). Both are accepted below, so editing works on either.
const BACKSPACE = String.fromCharCode(127);
const BACKSPACE_WIN = String.fromCharCode(8);
const SPACE = String.fromCharCode(32);
/** `? Email ›` - the one look every question has. */
function questionPrefix(question) {
    return `${ui_1.c.brand(ui_1.c.bold(ui_1.sym.question))} ${ui_1.c.bold(question)} ${ui_1.c.faint(ui_1.sym.pointer)}`;
}
/**
 * Rewrite the question line as a settled answer: `✔ Email · you@example.com`.
 * Only where the cursor can move; a dumb terminal keeps the raw exchange.
 */
function answered(question, value) {
    if (!process.stderr.isTTY || ui_1.c.bold('x') === 'x')
        return;
    process.stderr.write(`\x1b[1A\r\x1b[2K${ui_1.c.success(ui_1.sym.tick)} ${question} ${ui_1.c.faint('·')} ${value ? ui_1.c.brand(value) : ui_1.c.faint('skipped')}\n`);
}
function isInteractive() {
    // setRawMode is absent on a non-TTY stdin; requiring it here means
    // promptSecret can never be reached without the ability to stop echoing.
    return !!process.stdin.isTTY && !!process.stderr.isTTY && typeof process.stdin.setRawMode === 'function';
}
/**
 * Why we could not prompt, in terms the user can act on.
 *
 * On Windows this is very often Git Bash / MinTTY rather than a genuine pipe:
 * MinTTY does not hand Node a real console, so isTTY is false even with a human
 * at the keyboard. Saying "no interactive terminal" there sends people looking
 * for a bug that is not in this program.
 */
function noTtyAdvice() {
    if (process.platform === 'win32') {
        return ('No interactive terminal available. If you are using Git Bash or MinTTY, ' +
            'Node cannot read a password there - use PowerShell or Windows Terminal, ' +
            'or pipe the value in with the matching --*-stdin flag.');
    }
    return 'No interactive terminal available. Pipe the value in with the matching --*-stdin flag instead.';
}
/** Prompt for a line of visible text. */
async function promptText(question, opts = {}) {
    if (!isInteractive()) {
        throw (0, errors_1.localError)('NOT_INTERACTIVE', `Cannot prompt for "${question}". ${noTtyAdvice()}`, errors_1.ExitCode.Usage);
    }
    const rl = node_readline_1.default.createInterface({ input: process.stdin, output: process.stderr });
    try {
        const suffix = opts.default ? ` ${ui_1.c.faint(`(${opts.default})`)}` : '';
        const answer = (await new Promise((resolve) => rl.question(`${questionPrefix(question)}${suffix} `, resolve))).trim();
        const value = answer || opts.default || '';
        answered(question, value);
        return value;
    }
    finally {
        rl.close();
    }
}
/**
 * Prompt for a secret without echoing it.
 *
 * Implemented by hand rather than with readline's output-muting trick, which on
 * some terminals still writes the character before the mute callback runs. Raw
 * mode gives an unambiguous guarantee: keystrokes are consumed here and never
 * echoed.
 */
async function promptSecret(question) {
    if (!isInteractive()) {
        throw (0, errors_1.localError)('NOT_INTERACTIVE', `Cannot prompt for "${question}". ${noTtyAdvice()}`, errors_1.ExitCode.Usage);
    }
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw ?? false;
    process.stderr.write(`${questionPrefix(question)} `);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    return new Promise((resolve, reject) => {
        let value = '';
        const cleanup = () => {
            stdin.removeListener('data', onData);
            stdin.setRawMode(wasRaw);
            stdin.pause();
        };
        const onData = (chunk) => {
            for (const ch of chunk) {
                if (ch === '\n' || ch === '\r' || ch === CTRL_D) {
                    cleanup();
                    process.stderr.write('\n');
                    answered(question, value ? ui_1.c.faint('•'.repeat(Math.min(value.length, 12))) : '');
                    resolve(value);
                    return;
                }
                if (ch === CTRL_C) {
                    // Must terminate rather than return an empty secret, which would look
                    // to the caller like a deliberate blank password.
                    cleanup();
                    process.stderr.write('\n');
                    reject((0, errors_1.localError)('CANCELLED', 'Cancelled.', errors_1.ExitCode.Usage));
                    return;
                }
                if (ch === BACKSPACE || ch === BACKSPACE_WIN) {
                    value = value.slice(0, -1);
                    continue;
                }
                // Ignore other control characters: arrow keys arrive as escape sequences
                // and would otherwise be spliced into the password.
                if (ch >= SPACE)
                    value += ch;
            }
        };
        stdin.on('data', onData);
    });
}
/** Read all of stdin. Used by --password-stdin; a trailing newline is stripped. */
async function readStdin() {
    if (process.stdin.isTTY) {
        throw (0, errors_1.localError)('NO_STDIN', 'Expected input on stdin, but stdin is a terminal.', errors_1.ExitCode.Usage);
    }
    const chunks = [];
    for await (const chunk of process.stdin)
        chunks.push(Buffer.from(chunk));
    return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}
/**
 * Resolve a secret from either stdin or an interactive prompt.
 * `fromStdin` is the value of the command's --*-stdin flag.
 */
async function resolveSecret(fromStdin, question, nextIfImpossible = []) {
    if (fromStdin) {
        const value = await readStdin();
        if (!value)
            throw (0, errors_1.localError)('EMPTY_SECRET', 'Read an empty value from stdin.', errors_1.ExitCode.Usage);
        return value;
    }
    if (!isInteractive()) {
        throw (0, errors_1.localError)('NOT_INTERACTIVE', `Cannot prompt for ${question.toLowerCase()}. ${noTtyAdvice()}`, errors_1.ExitCode.Usage, nextIfImpossible);
    }
    const value = await promptSecret(question);
    if (!value)
        throw (0, errors_1.localError)('EMPTY_SECRET', 'No value entered.', errors_1.ExitCode.Usage);
    return value;
}
/** Yes/no confirmation. Returns `defaultValue` when non-interactive. */
async function confirm(question, defaultValue = false) {
    if (!isInteractive())
        return defaultValue;
    const hint = defaultValue ? 'Y/n' : 'y/N';
    const rl = node_readline_1.default.createInterface({ input: process.stdin, output: process.stderr });
    try {
        const raw = (await new Promise((resolve) => rl.question(`${questionPrefix(question)} ${ui_1.c.faint(`(${hint})`)} `, resolve))).trim().toLowerCase();
        const yes = raw ? raw === 'y' || raw === 'yes' : defaultValue;
        answered(question, yes ? 'yes' : 'no');
        return yes;
    }
    finally {
        rl.close();
    }
}
/**
 * Pick one option with the arrow keys (or j/k, or its number), Enter to accept.
 *
 * Falls back to a numbered text prompt when raw mode is unavailable, so it
 * works in every terminal promptText works in. Ctrl+C cancels, exactly as a
 * secret prompt does, rather than silently choosing the default.
 */
async function promptSelect(question, choices, opts = {}) {
    if (!isInteractive()) {
        throw (0, errors_1.localError)('NOT_INTERACTIVE', `Cannot prompt for "${question}". ${noTtyAdvice()}`, errors_1.ExitCode.Usage);
    }
    if (!choices.length)
        throw (0, errors_1.localError)('NO_CHOICES', `Nothing to choose for "${question}".`, errors_1.ExitCode.Usage);
    let index = Math.max(0, choices.findIndex((ch) => ch.value === opts.default));
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw ?? false;
    const labelWidth = Math.max(...choices.map((ch) => (0, ui_1.width)(ch.label)));
    const lines = () => [
        `${questionPrefix(question)} ${ui_1.c.faint('↑↓ to move · enter to select')}`,
        ...choices.map((ch, i) => {
            const active = i === index;
            const marker = active ? ui_1.c.accent(ui_1.sym.pointer) : ' ';
            const label = active ? ui_1.c.bold(ui_1.c.brand(ch.label)) : ch.label;
            const hint = ch.hint ? `  ${ui_1.c.muted(ch.hint)}` : '';
            return `  ${marker} ${label}${' '.repeat(labelWidth - (0, ui_1.width)(ch.label))}${hint}`;
        }),
    ];
    let drawn = 0;
    const draw = () => {
        if (drawn)
            process.stderr.write(`\x1b[${drawn}A\r`);
        const out = lines();
        process.stderr.write(out.map((l) => `\x1b[2K${l}`).join('\n') + '\n');
        drawn = out.length;
    };
    const clear = () => {
        process.stderr.write(`\x1b[${drawn}A\r\x1b[0J`);
    };
    process.stderr.write('\x1b[?25l');
    draw();
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    return new Promise((resolve, reject) => {
        const cleanup = () => {
            stdin.removeListener('data', onData);
            stdin.setRawMode(wasRaw);
            stdin.pause();
            process.stderr.write('\x1b[?25h');
        };
        const onData = (chunk) => {
            if (chunk === CTRL_C) {
                cleanup();
                clear();
                reject((0, errors_1.localError)('CANCELLED', 'Cancelled.', errors_1.ExitCode.Usage));
                return;
            }
            if (chunk === '\r' || chunk === '\n') {
                cleanup();
                clear();
                const picked = choices[index];
                process.stderr.write(`${ui_1.c.success(ui_1.sym.tick)} ${question} ${ui_1.c.faint('·')} ${ui_1.c.brand(picked.label)}\n`);
                resolve(picked.value);
                return;
            }
            if (chunk === '\x1b[A' || chunk === 'k')
                index = (index - 1 + choices.length) % choices.length;
            else if (chunk === '\x1b[B' || chunk === 'j')
                index = (index + 1) % choices.length;
            else if (/^[1-9]$/.test(chunk) && Number(chunk) <= choices.length)
                index = Number(chunk) - 1;
            else
                return;
            draw();
        };
        stdin.on('data', onData);
    });
}
//# sourceMappingURL=prompt.js.map