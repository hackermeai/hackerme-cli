"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerInit = registerInit;
const node_os_1 = __importDefault(require("node:os"));
const config_1 = require("../core/config");
const weblinks_1 = require("../core/weblinks");
const paths_1 = require("../core/paths");
const http_1 = require("../core/http");
const errors_1 = require("../core/errors");
const output_1 = require("../core/output");
const prompt_1 = require("../core/prompt");
const ui_1 = require("../core/ui");
function registerInit(program) {
    program
        .command('init')
        .description('Connect this profile to a HackerMe environment')
        .option('--env <name>', `named environment (${Object.keys(config_1.KNOWN_ENVIRONMENTS).join(', ')})`)
        .option('--force', 'overwrite an existing profile')
        .option('-y, --yes', 'accept defaults without prompting')
        .option('--set-default', 'make this the default profile')
        .option('--api-key-stdin', 'read an existing API key from stdin and authenticate with it')
        .addHelpText('after', [
        '',
        'Why the key comes from stdin:',
        '  Never a flag: arguments are visible to other processes via ps, land in',
        '  shell history, and are recorded verbatim in an AI agent’s transcript.',
    ].join('\n'))
        .action(async (flags, cmd) => {
        const globals = cmd.optsWithGlobals();
        await runInit(flags, globals);
    });
}
async function runInit(flags, globals) {
    const profile = globals.profile || process.env.HACKERME_PROFILE || config_1.DEFAULT_PROFILE;
    const config = (0, config_1.loadConfig)();
    const existing = config.profiles[profile];
    if (existing && !flags.force) {
        throw (0, errors_1.localError)('PROFILE_EXISTS', `Profile "${profile}" is already configured (${existing.apiUrl}).`, errors_1.ExitCode.Usage, ['hackerme init --force', 'hackerme status'], { profile, api_url: existing.apiUrl });
    }
    const resolvedApi = await resolveApiUrl(flags, globals, existing?.apiUrl, profile);
    const apiUrl = (0, config_1.normalizeApiUrl)(resolvedApi);
    const timezone = globals.timezone || process.env.HACKERME_TZ || existing?.timezone || (0, config_1.systemTimezone)();
    /* The site is not simply the API origin: locally the API answers on :3000
       while nginx serves the SPA on :80. Recorded explicitly so the links handed
       to the user for anything that takes a payment are right on every profile. */
    const webUrl = (0, config_1.normalizeApiUrl)(globals.webUrl
        || process.env.HACKERME_WEB_URL
        || (flags.env ? weblinks_1.KNOWN_WEB_URLS[flags.env] : undefined)
        || existing?.webUrl
        || knownWebUrlForApi(apiUrl)
        || (0, weblinks_1.inferWebUrl)(apiUrl));
    (0, paths_1.ensureHomeDir)();
    // Confirm the endpoint answers before writing it down. /api/sysinfo is public
    // (app.ts) so this needs no credentials, and catching a typo'd URL now beats
    // surfacing it as a confusing failure on the first real command.
    let serverVersion;
    const probe = (0, ui_1.spinner)(`Connecting to ${apiUrl}`);
    try {
        const client = new http_1.ApiClient({ apiUrl, timezone, timeoutMs: 10_000, verbose: !!globals.verbose });
        const sysinfo = await client.request({ path: '/api/sysinfo' });
        serverVersion = sysinfo?.version;
        probe.succeed(`Connected to ${apiUrl} ${ui_1.c.muted(`· api ${serverVersion ?? 'version unknown'}`)}`);
    }
    catch (e) {
        probe.stop();
        // A save-blocking failure here would make the CLI unusable offline or while
        // the API is down, so this is a warning: the URL is recorded either way.
        (0, output_1.warn)(`could not reach ${apiUrl} ${ui_1.c.muted(`(${e?.details?.cause ?? e?.message ?? e})`)}`);
        (0, ui_1.note)(`  Saving the profile anyway. Run hackerme status --check once the API is up.`);
    }
    config.profiles[profile] = { apiUrl, webUrl, timezone, ...(serverVersion ? { serverVersion } : {}) };
    // First profile written becomes the default; otherwise only on request.
    if (flags.setDefault || Object.keys(config.profiles).length === 1) {
        config.defaultProfile = profile;
    }
    (0, config_1.saveConfig)(config);
    /* Adopting a key is done AFTER the profile is saved, because verifying it
       needs the API URL we just recorded — and verified BEFORE it is stored, so a
       mistyped key fails here rather than on the next command with a bare 401. */
    let adopted = null;
    if (flags.apiKeyStdin) {
        const { readStdin } = await Promise.resolve().then(() => __importStar(require('../core/prompt')));
        const key = (await readStdin()).trim();
        if (!key.startsWith('hm_')) {
            throw (0, errors_1.localError)('INVALID_API_KEY', 'That does not look like a HackerMe API key (they start with "hm_").', errors_1.ExitCode.Usage);
        }
        const client = new http_1.ApiClient({ apiUrl, timezone, timeoutMs: 15_000, verbose: !!globals.verbose });
        const checking = (0, ui_1.spinner)('Verifying API key');
        let me;
        try {
            me = await client.request({ path: '/api/user/me', apiKey: key });
        }
        finally {
            checking.stop();
        }
        const { saveApiKey } = await Promise.resolve().then(() => __importStar(require('../core/credentials')));
        saveApiKey(profile, { key, prefix: key.slice(0, 10), last4: key.slice(-4), setAt: Date.now() });
        adopted = { prefix: key.slice(0, 10), email: me.user?.email ?? null };
    }
    const isDefault = config.defaultProfile === profile;
    (0, output_1.ok)({
        profile,
        api_url: apiUrl,
        web_url: webUrl,
        timezone,
        ...(adopted ? { authenticated_as: adopted.email, api_key_prefix: adopted.prefix } : {}),
        server_version: serverVersion ?? null,
        config_path: (0, paths_1.configPath)(),
        is_default: isDefault,
        next: adopted ? ['hackerme whoami'] : ['hackerme register', 'hackerme login'],
    }, () => {
        // A non-default profile has to be named on every command, so the hints do too.
        const scoped = (command) => (isDefault ? command : `${command} --profile ${profile}`);
        const env = envNameForApi(apiUrl);
        (0, ui_1.print)('', (0, ui_1.title)(`Profile ${profile} is ready`, { icon: ui_1.c.success(ui_1.sym.tick) }), '', (0, ui_1.kv)([
            ['Environment', env ?? ui_1.c.muted('custom')],
            ['API', `${apiUrl}  ${serverVersion ? ui_1.c.muted(`v${serverVersion}`) : (0, ui_1.none)('not reachable')}`],
            ['Web app', webUrl],
            ['Timezone', timezone],
            ['Config', tildify((0, paths_1.configPath)())],
            ['Default', isDefault ? 'yes' : ui_1.c.muted('no · pass --profile, or re-run with --set-default')],
            adopted && ['Signed in', `${ui_1.c.bold(adopted.email ?? 'unknown')} ${ui_1.c.muted(`· API key ${adopted.prefix}…`)}`],
        ]), '', adopted
            ? (0, ui_1.nextSteps)([
                [scoped('hackerme whoami'), 'check the account'],
                [scoped('hackerme scan create --target example.com'), 'run a scan'],
            ])
            : (0, ui_1.nextSteps)([
                [scoped('hackerme login'), 'sign in to your account'],
                [scoped('hackerme register'), 'or create one'],
            ]));
    });
}
/** `/Users/you/.hackerme/config.json` as `~/.hackerme/config.json`. */
function tildify(p) {
    const home = node_os_1.default.homedir();
    return home && p.startsWith(`${home}/`) ? `~${p.slice(home.length)}` : p;
}
/** The named environment an API origin belongs to, if it is a known one. */
function envNameForApi(apiUrl) {
    for (const [env, api] of Object.entries(config_1.KNOWN_ENVIRONMENTS)) {
        if ((0, config_1.normalizeApiUrl)(api) === apiUrl)
            return env;
    }
    return undefined;
}
/** The site paired with a known API origin, so `--api-url` alone still gets it right. */
function knownWebUrlForApi(apiUrl) {
    const env = envNameForApi(apiUrl);
    return env ? weblinks_1.KNOWN_WEB_URLS[env] : undefined;
}
const CUSTOM_ENV = '__custom__';
/** Flag > --env > prompt > existing > production. */
async function resolveApiUrl(flags, globals, existing, profile) {
    if (globals.apiUrl)
        return globals.apiUrl;
    if (process.env.HACKERME_API_URL)
        return process.env.HACKERME_API_URL;
    if (flags.env) {
        const known = config_1.KNOWN_ENVIRONMENTS[flags.env];
        if (!known) {
            throw (0, errors_1.localError)('UNKNOWN_ENV', `Unknown environment "${flags.env}". Known: ${Object.keys(config_1.KNOWN_ENVIRONMENTS).join(', ')}. Pass --api-url for anything else.`, errors_1.ExitCode.Usage);
        }
        return known;
    }
    const fallback = existing || config_1.KNOWN_ENVIRONMENTS.production;
    if (flags.yes || !(0, prompt_1.isInteractive)())
        return fallback;
    const o = (0, output_1.outputOptions)();
    if (!o.json && !o.quiet) {
        process.stderr.write(`\n${(0, ui_1.title)('Set up HackerMe', { subtitle: `profile ${profile} · saved to ${tildify((0, paths_1.configPath)())}` })}\n\n`);
    }
    const existingEnv = existing ? envNameForApi((0, config_1.normalizeApiUrl)(existing)) : undefined;
    const picked = await (0, prompt_1.promptSelect)('Which environment?', [
        ...Object.entries(config_1.KNOWN_ENVIRONMENTS).map(([name, url]) => ({ value: name, label: name, hint: url })),
        { value: CUSTOM_ENV, label: 'custom', hint: 'enter an API URL' },
    ], { default: existing ? existingEnv ?? CUSTOM_ENV : 'production' });
    if (picked !== CUSTOM_ENV)
        return config_1.KNOWN_ENVIRONMENTS[picked];
    return (0, prompt_1.promptText)('API URL', { default: existing && !existingEnv ? existing : undefined });
}
//# sourceMappingURL=init.js.map