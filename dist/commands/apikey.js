"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerApiKey = registerApiKey;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_os_1 = __importDefault(require("node:os"));
const context_1 = require("../core/context");
const credentials_1 = require("../core/credentials");
const step_up_1 = require("../core/step-up");
const errors_1 = require("../core/errors");
const output_1 = require("../core/output");
const prompt_1 = require("../core/prompt");
const ui_1 = require("../core/ui");
/** Inside this window an expiry is worth flagging before it breaks a pipeline. */
const EXPIRY_WARNING_MS = 14 * 86_400_000;
function registerApiKey(program) {
    const apikey = program.command('apikey').description('Manage programmatic API keys');
    /* ── list ──────────────────────────────────────────────────────────────── */
    apikey
        .command('list')
        .description('List your API keys')
        .action(async (_flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const session = (0, context_1.requireSession)(ctx);
        const res = await whileLoading('Loading API keys…', () => ctx.client.request({
            path: '/api/apikeys',
            token: session.token,
        }));
        const active = (0, credentials_1.getProfileCredentials)(ctx.profile).apiKey;
        (0, output_1.ok)({ keys: res.keys, limit: res.limit, in_use_prefix: active?.prefix ?? null }, () => {
            /* `0` means no limit; ABSENT means we were not told. Rendering the
               second as the first would invent a policy, and interpolating it
               raw printed "2 of undefined allowed". Say only what we know. */
            const used = res.limit === 0 ? `${res.keys.length} · no limit`
                : Number.isFinite(Number(res.limit)) ? `${res.keys.length} of ${res.limit} allowed`
                    : `${res.keys.length} key${res.keys.length === 1 ? '' : 's'}`;
            if (!res.keys.length) {
                (0, ui_1.print)((0, ui_1.title)('API keys', { meta: ui_1.c.muted(used) }), ui_1.c.muted('  No API keys yet.'), '', (0, ui_1.nextSteps)([['hackerme apikey create --name ci --expires <date>', 'create one']]));
                return;
            }
            const inUse = (k) => active?.prefix === k.prefix;
            (0, ui_1.print)((0, ui_1.title)('API keys', { meta: ui_1.c.muted(used) }), '', (0, ui_1.table)(res.keys, [
                { header: 'ID', align: 'right', value: (k) => `${inUse(k) ? ui_1.c.accent(ui_1.sym.pointer) : ' '} ${ui_1.c.bold(String(k.id))}` },
                { header: 'Name', shrink: true, minWidth: 10, value: (k) => k.name },
                { header: 'Key', value: (k) => ui_1.c.muted(maskedKey(k)) },
                { header: 'Created', value: (k) => ui_1.c.muted((0, ui_1.relativeTime)(k.created_at)) },
                { header: 'Last used', value: (k) => (k.last_used_at ? (0, ui_1.relativeTime)(k.last_used_at) : ui_1.c.faint('not yet')) },
                { header: 'Expires', value: (k) => expiryText(k.expires_at) },
            ]), res.keys.some(inUse) && `\n  ${ui_1.c.accent(ui_1.sym.pointer)} ${ui_1.c.muted('in use by this profile')}`);
        });
    });
    /* ── create ────────────────────────────────────────────────────────────── */
    apikey
        .command('create')
        .description('Create a new API key (needs SMS confirmation)')
        .option('--name <name>', 'what this key is for, e.g. ci', 'api key')
        .option('--expires <date>', 'expiry date, e.g. 2027-01-31 (default: never)')
        .option('--output <file>', 'write the key to a file (mode 0600) instead of printing it')
        .option('--use', 'also store the key as this profile’s credential')
        .addHelpText('after', [
        '',
        'The key is shown ONCE and cannot be retrieved again.',
        '',
        'Prefer --expires. A key with no expiry is a longer-lived secret than the',
        '7-day session token, and there is no way to notice it has been copied.',
    ].join('\n'))
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const session = (0, context_1.requireSession)(ctx);
        // The spinner sits inside the attempt so it is cleared before the SMS prompt.
        const res = await (0, step_up_1.withStepUp)(ctx, session.token, (stepUpToken) => (0, ui_1.withSpinner)('Creating API key…', () => ctx.client.request({
            method: 'POST',
            path: '/api/apikeys',
            body: { name: flags.name, ...(flags.expires ? { expires_at: flags.expires } : {}) },
            token: session.token,
            stepUpToken,
        }), (r) => `Created API key ${ui_1.c.bold(r.name)} ${ui_1.c.muted(`· id ${r.id}`)}`), { scope: 'generate_api_key' });
        if (flags.use) {
            (0, credentials_1.saveApiKey)(ctx.profile, {
                key: res.api_key, prefix: res.prefix, last4: res.last4, setAt: Date.now(),
            });
        }
        let writtenTo = null;
        if (flags.output)
            writtenTo = writeKeyFile(flags.output, res.api_key);
        // Human output carries this in its own block; a script still gets it on stderr.
        if (!res.expires_at && ctx.json) {
            (0, output_1.warn)('this key never expires — consider --expires next time');
        }
        (0, output_1.ok)({
            id: res.id, name: res.name, prefix: res.prefix, last4: res.last4,
            expires_at: res.expires_at,
            ...(writtenTo ? { written_to: writtenTo } : { api_key: res.api_key }),
            in_use: !!flags.use,
        }, () => {
            const details = (0, ui_1.kv)([
                writtenTo ? ['Saved to', `${writtenTo} ${ui_1.c.muted('(mode 0600)')}`] : null,
                writtenTo ? ['Key', ui_1.c.muted(maskedKey(res))] : null,
                ['Expires', res.expires_at
                        ? `${dateOnly(res.expires_at)} ${ui_1.c.muted(`· ${(0, ui_1.relativeTime)(res.expires_at)}`)}`
                        : `${ui_1.c.warning(`${ui_1.sym.warn} never`)} ${ui_1.c.muted('· consider --expires next time')}`],
                flags.use && ['Profile', `${ctx.profile} ${ui_1.c.muted('· now authenticates with this key')}`],
            ]);
            if (writtenTo) {
                (0, ui_1.print)(details);
                return;
            }
            const warning = `  ${ui_1.c.warning(ui_1.sym.warn)} ${ui_1.c.bold('Store it now.')} ${ui_1.c.muted('It won’t be shown again.')}`;
            if (!process.stdout.isTTY) {
                /* `--human` into a pipe: stdout carries the key and nothing else, so
                   `KEY=$(hackerme apikey create --human)` captures exactly the key. */
                process.stdout.write(`${res.api_key}\n`);
                process.stderr.write(`${warning}\n\n${details}\n`);
                return;
            }
            (0, ui_1.print)('', (0, ui_1.box)(['', res.api_key, ''], { title: 'Your new API key', tone: 'accent', padding: 2 }), warning, '', details);
        });
    });
    /* ── revoke ────────────────────────────────────────────────────────────── */
    apikey
        .command('revoke')
        .argument('<id>', 'key id from `hackerme apikey list`')
        .description('Revoke an API key immediately')
        .option('-y, --yes', 'skip the confirmation prompt')
        .action(async (idRaw, flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const session = (0, context_1.requireSession)(ctx);
        const id = Number(idRaw);
        if (!Number.isInteger(id) || id <= 0) {
            throw (0, errors_1.localError)('INVALID_KEY_ID', `Key id must be a positive integer, got "${idRaw}"`, errors_1.ExitCode.Usage, [
                'hackerme apikey list',
            ]);
        }
        if (!flags.yes) {
            if (!(0, prompt_1.isInteractive)()) {
                throw (0, errors_1.localError)('CONFIRMATION_REQUIRED', 'Revoking takes effect immediately and cannot be undone. Re-run with --yes.', errors_1.ExitCode.Usage, [`hackerme apikey revoke ${id} --yes`]);
            }
            // The prompt's own context, so it is written whatever the output mode.
            process.stderr.write(`\n${ui_1.c.danger(`${ui_1.sym.warn} ${ui_1.c.bold(`Revoke key ${id}`)}`)}\n` +
                `  ${ui_1.c.muted('Anything using it stops working at once. This cannot be undone.')}\n\n`);
            if (!(await (0, prompt_1.confirm)(`Revoke key ${id}?`, false))) {
                throw (0, errors_1.localError)('CANCELLED', 'Cancelled — nothing was revoked.', errors_1.ExitCode.Usage);
            }
        }
        await (0, ui_1.withSpinner)(`Revoking key ${id}…`, () => ctx.client.request({ method: 'DELETE', path: `/api/apikeys/${id}`, token: session.token }), `Revoked key ${ui_1.c.bold(String(id))}`);
        (0, output_1.ok)({ id, revoked: true }, () => {
            (0, ui_1.print)(ui_1.c.muted('  Requests using it are refused from now on.'));
        });
    });
    /* ── use / forget ──────────────────────────────────────────────────────── */
    apikey
        .command('use')
        .description('Authenticate this profile with an API key (read from stdin)')
        .addHelpText('after', [
        '',
        'The key is read from stdin, never from a flag — arguments are visible to',
        'other processes via ps, land in shell history, and are recorded verbatim',
        'in an AI agent’s transcript.',
        '',
        '  printf %s "$HACKERME_KEY" | hackerme apikey use',
        '',
        'This REPLACES any password session on the profile: one identity per profile.',
    ].join('\n'))
        .action(async (_flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const key = (await (0, prompt_1.readStdin)()).trim();
        if (!key.startsWith('hm_')) {
            throw (0, errors_1.localError)('INVALID_API_KEY', 'That does not look like a HackerMe API key (they start with "hm_").', errors_1.ExitCode.Usage);
        }
        // Prove it works BEFORE storing it, so a typo fails now rather than on the
        // next command with a confusing 401.
        const res = await (0, ui_1.withSpinner)('Checking the key…', () => ctx.client.request({
            path: '/api/user/me',
            apiKey: key,
        }), 'Signed in with an API key');
        (0, credentials_1.saveApiKey)(ctx.profile, {
            key, prefix: key.slice(0, 10), last4: key.slice(-4), setAt: Date.now(),
        });
        (0, output_1.ok)({ profile: ctx.profile, prefix: key.slice(0, 10), email: res.user?.email ?? null }, () => {
            (0, ui_1.print)((0, ui_1.kv)([
                ['Account', ui_1.c.bold(res.user?.email ?? '?')],
                ['Profile', ctx.profile],
                ['Key', ui_1.c.muted(maskedKey({ prefix: key.slice(0, 10), last4: key.slice(-4) }))],
            ]), ui_1.c.muted('  Any password session on this profile has been cleared.'));
        });
    });
    apikey
        .command('forget')
        .description('Stop using the stored API key on this profile')
        .action(async (_flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const had = (0, credentials_1.clearApiKey)(ctx.profile);
        (0, output_1.ok)({ profile: ctx.profile, cleared: had }, () => {
            if (!had) {
                (0, ui_1.print)(ui_1.c.muted(`No API key stored for profile ${ctx.profile}.`));
                return;
            }
            // Local only — the key is still live server-side until revoked.
            (0, ui_1.print)(`${ui_1.c.success(ui_1.sym.tick)} Forgot the API key for profile ${ui_1.c.bold(ctx.profile)}`, `${ui_1.c.warning(ui_1.sym.warn)} The key itself still works until it is revoked.`, '', (0, ui_1.nextSteps)([
                ['hackerme login', 'sign in with your password'],
                ['hackerme apikey revoke <id>', 'turn the key off for good'],
            ]));
        });
    });
}
/** A spinner that clears without a final line, for a read whose result is the output itself. */
async function whileLoading(message, work) {
    const s = (0, ui_1.spinner)(message);
    try {
        return await work();
    }
    finally {
        s.stop();
    }
}
/** `hm_3f9a1b2…9c1d`: the two halves the server shows, never the secret between. */
function maskedKey(k) {
    return `${k.prefix}…${k.last4}`;
}
/** `Jan 31, 2027`: an expiry is chosen as a date, so a time of day is noise. */
function dateOnly(input) {
    return (0, ui_1.shortDate)(input).replace(/ \d{2}:\d{2}$/, '');
}
/** Expiry coloured by how soon it bites: gone, soon, never, or comfortably later. */
function expiryText(expiresAt, now = Date.now()) {
    if (!expiresAt)
        return ui_1.c.warning('never');
    const t = new Date(expiresAt).getTime();
    if (!Number.isFinite(t))
        return String(expiresAt);
    if (t <= now)
        return ui_1.c.danger(`expired ${(0, ui_1.relativeTime)(t, now)}`);
    if (t - now < EXPIRY_WARNING_MS)
        return ui_1.c.warning((0, ui_1.relativeTime)(t, now));
    return (0, ui_1.relativeTime)(t, now);
}
/** Write a key to disk owner-only — it is a bearer credential. */
function writeKeyFile(target, key) {
    const resolved = node_path_1.default.resolve(target.replace(/^~(?=$|\/|\\)/, node_os_1.default.homedir()));
    try {
        node_fs_1.default.writeFileSync(resolved, `${key}\n`, { mode: 0o600 });
        if (process.platform !== 'win32') {
            try {
                node_fs_1.default.chmodSync(resolved, 0o600);
            }
            catch { /* mode from writeFileSync stands */ }
        }
    }
    catch (e) {
        throw (0, errors_1.localError)('OUTPUT_WRITE_FAILED', `Could not write ${resolved}: ${e?.message ?? e}`, errors_1.ExitCode.Usage);
    }
    return resolved;
}
//# sourceMappingURL=apikey.js.map