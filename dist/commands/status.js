"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerStatus = registerStatus;
const node_os_1 = __importDefault(require("node:os"));
const context_1 = require("../core/context");
const credentials_1 = require("../core/credentials");
const config_1 = require("../core/config");
const paths_1 = require("../core/paths");
const output_1 = require("../core/output");
const ui_1 = require("../core/ui");
/*
 * `hackerme status` - everything about local state, and nothing secret.
 *
 * Offline by default so it stays useful when the API is unreachable, which is
 * exactly when someone reaches for it. `--check` adds the one network call.
 * Safe to paste into a support ticket: no token, no password, only the file
 * MODES (which are the thing worth auditing).
 */
function registerStatus(program) {
    program
        .command('status')
        .description("Show this profile's configuration and sign-in state")
        .option('--check', 'also contact the API to confirm it is reachable')
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const config = (0, config_1.loadConfig)();
        const { session, pending2fa, apiKey } = (0, credentials_1.getProfileCredentials)(ctx.profile);
        const grants = (0, credentials_1.listStepUpGrants)(ctx.profile);
        const expired = (0, credentials_1.isSessionExpired)(session);
        const loggedIn = !!session?.token && !expired;
        let reachable = null;
        let serverVersion = null;
        if (flags.check) {
            const probe = (0, ui_1.spinner)(`Checking ${ctx.apiUrl}`);
            try {
                const info = await ctx.client.request({ path: '/api/sysinfo' });
                reachable = true;
                serverVersion = info?.version ?? null;
            }
            catch {
                reachable = false;
            }
            finally {
                probe.stop();
            }
        }
        const configMode = (0, paths_1.checkPermissions)((0, paths_1.configPath)());
        const credsMode = (0, paths_1.checkPermissions)((0, paths_1.credentialsPath)());
        (0, output_1.ok)({
            profile: ctx.profile,
            api_url: ctx.apiUrl,
            web_url: ctx.webUrl,
            timezone: ctx.timezone,
            logged_in: loggedIn || !!apiKey,
            auth_method: apiKey ? 'api_key' : (loggedIn ? 'session' : null),
            api_key_prefix: apiKey?.prefix ?? null,
            session_expired: !!session?.token && expired,
            session_expires_at: session?.expiresAt ? new Date(session.expiresAt).toISOString() : null,
            user_email: session?.user?.email ?? null,
            pending_2fa: pending2fa
                ? { email: pending2fa.email, expires_at: new Date(pending2fa.expiresAt).toISOString() }
                : null,
            step_up_grants: grants.map((g) => ({
                scope: g.scope,
                seconds_remaining: Math.max(0, Math.round((g.expiresAt - Date.now()) / 1000)),
            })),
            profiles: Object.keys(config.profiles),
            default_profile: config.defaultProfile,
            paths: { home: (0, paths_1.homeDir)(), config: (0, paths_1.configPath)(), credentials: (0, paths_1.credentialsPath)() },
            permissions_warning: {
                config: configMode,
                credentials: credsMode,
            },
            ...(flags.check ? { reachable, server_version: serverVersion } : {}),
        }, () => {
            const isDefault = config.defaultProfile === ctx.profile;
            // A non-default profile has to be named on every command, so the hints do too.
            const scoped = (command) => (isDefault ? command : `${command} --profile ${ctx.profile}`);
            /* One headline state, then the detail. An API key supersedes a session
               on this profile, so it is reported first — otherwise `status` would
               describe a credential that is not the one being sent. */
            let state;
            const authRows = [];
            if (apiKey) {
                state = (0, ui_1.pill)('API key', 'success');
                authRows.push(['Auth', `API key ${ui_1.c.muted(`${apiKey.prefix}…${apiKey.last4}`)}`]);
            }
            else if (loggedIn) {
                state = (0, ui_1.pill)('signed in', 'success');
                authRows.push(['Auth', 'session']);
                if (session?.user?.email)
                    authRows.push(['Account', session.user.email]);
                if (session?.expiresAt) {
                    authRows.push(['Expires', `${(0, ui_1.shortDate)(session.expiresAt)} ${ui_1.c.muted(`· ${(0, ui_1.relativeTime)(session.expiresAt)}`)}`]);
                }
            }
            else if (session?.token && expired) {
                state = (0, ui_1.pill)('session expired', 'danger');
                if (session.user?.email)
                    authRows.push(['Account', session.user.email]);
                authRows.push(['Expired', `${(0, ui_1.shortDate)(session.expiresAt)} ${ui_1.c.muted(`· ${(0, ui_1.relativeTime)(session.expiresAt)}`)}`]);
            }
            else if (pending2fa) {
                state = (0, ui_1.pill)('two-factor pending', 'warning');
                authRows.push(['Account', pending2fa.email]);
                authRows.push(['Code expires', (0, ui_1.relativeTime)(pending2fa.expiresAt)]);
            }
            else {
                state = (0, ui_1.pill)('not signed in', 'muted');
            }
            if (grants.length) {
                authRows.push([
                    'Step-up',
                    grants
                        .map((g) => `${g.scope} ${ui_1.c.muted(`${(0, ui_1.duration)(Math.max(0, g.expiresAt - Date.now()))} left`)}`)
                        .join(', '),
                ]);
            }
            let api = ctx.apiUrl;
            if (flags.check) {
                api += reachable
                    ? `  ${ui_1.c.success(ui_1.sym.tick)} ${ui_1.c.success('reachable')}${serverVersion ? ui_1.c.muted(` · v${serverVersion}`) : ''}`
                    : `  ${ui_1.c.danger(ui_1.sym.cross)} ${ui_1.c.danger('unreachable')}`;
            }
            const fileMode = (mode) => mode ? `  ${ui_1.c.warning(ui_1.sym.warn)} ${ui_1.c.warning(`mode ${mode}, expected 600`)}` : '';
            // Shared label width, so the columns line up from one section to the next.
            const labels = ['Profile', 'API', 'Web app', 'Timezone', 'Auth', 'Account', 'Expires', 'Expired', 'Code expires', 'Step-up', 'Profiles', 'Config', 'Credentials'];
            const w = Math.max(...labels.map((l) => l.length));
            const rows = (list) => (0, ui_1.kv)(list.map((r) => (r ? [r[0].padEnd(w), r[1]] : null)));
            const steps = [];
            if (flags.check && !reachable)
                steps.push([scoped('hackerme init --force'), 'point the profile at a different API']);
            if (!apiKey && !loggedIn) {
                if (pending2fa)
                    steps.push([scoped('hackerme login --otp <6-digit-code>'), 'finish signing in']);
                else
                    steps.push([scoped('hackerme login'), 'sign in']);
            }
            const profileNames = Object.keys(config.profiles);
            (0, ui_1.print)((0, ui_1.title)('HackerMe CLI', { meta: `${ui_1.c.muted(`v${process.env.HACKERME_CLI_VERSION ?? 'unknown'}`)}  ${state}` }), '', (0, ui_1.section)('Profile'), rows([
                ['Profile', `${ui_1.c.bold(ctx.profile)}${isDefault ? ui_1.c.muted(' (default profile)') : ''}`],
                ['API', api],
                ['Web app', ctx.webUrl],
                ['Timezone', ctx.timezone],
            ]), authRows.length > 0 && '', authRows.length > 0 && (0, ui_1.section)('Sign-in'), authRows.length > 0 && rows(authRows), '', (0, ui_1.section)('Local files'), rows([
                ['Profiles', profileNames.length ? profileNames.join(', ') : (0, ui_1.none)('none')],
                ['Config', `${tildify((0, paths_1.configPath)())}${fileMode(configMode)}`],
                ['Credentials', `${tildify((0, paths_1.credentialsPath)())}${fileMode(credsMode)}`],
            ]), steps.length > 0 && !(0, output_1.outputOptions)().quiet && '', steps.length > 0 && !(0, output_1.outputOptions)().quiet && (0, ui_1.nextSteps)(steps));
        });
    });
}
/** `/Users/you/.hackerme/config.json` as `~/.hackerme/config.json`. */
function tildify(p) {
    const home = node_os_1.default.homedir();
    return home && p.startsWith(`${home}/`) ? `~${p.slice(home.length)}` : p;
}
//# sourceMappingURL=status.js.map