"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOutputOptions = resolveOutputOptions;
exports.buildContext = buildContext;
exports.requireCredential = requireCredential;
exports.credHeaders = credHeaders;
exports.requireSession = requireSession;
const http_1 = require("./http");
const config_1 = require("./config");
const credentials_1 = require("./credentials");
const errors_1 = require("./errors");
const output_1 = require("./output");
const weblinks_1 = require("./weblinks");
const DEFAULT_TIMEOUT_MS = 30_000;
function resolveTimeout(raw) {
    if (raw === undefined)
        return DEFAULT_TIMEOUT_MS;
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) {
        throw (0, errors_1.localError)('INVALID_TIMEOUT', `--timeout must be a positive number of milliseconds, got "${raw}"`, errors_1.ExitCode.Usage);
    }
    return n;
}
/**
 * Output settings for a set of parsed global flags. Shared by the root
 * preAction hook and buildContext so both can never disagree.
 *
 * --json is forced on when stdout is not a TTY: an agent piping output should
 * never have to remember the flag, and human text in a pipe is unparseable.
 * --human is the escape hatch for the other direction (piping into `less`, or
 * capturing a readable transcript), so the auto-detection is never a trap.
 */
function resolveOutputOptions(flags) {
    return {
        json: flags.human === true
            ? false
            : flags.json === true || (flags.json === undefined && !process.stdout.isTTY),
        // commander maps --no-color to `color: false`.
        color: (0, output_1.colorAllowed)(flags.color !== false),
        quiet: flags.quiet === true,
    };
}
function buildContext(flags) {
    const config = (0, config_1.loadConfig)();
    const profile = flags.profile || process.env.HACKERME_PROFILE || config.defaultProfile || config_1.DEFAULT_PROFILE;
    const profileConfig = config.profiles[profile] ?? null;
    const rawApiUrl = flags.apiUrl || process.env.HACKERME_API_URL || profileConfig?.apiUrl;
    if (!rawApiUrl) {
        throw (0, errors_1.localError)('NOT_INITIALIZED', `No API URL for profile "${profile}". Run \`hackerme init\`, or pass --api-url.`, errors_1.ExitCode.Usage, ['hackerme init'], { profile });
    }
    const timezone = flags.timezone || process.env.HACKERME_TZ || profileConfig?.timezone || (0, config_1.systemTimezone)();
    // Inferred only as a fallback for a profile written before webUrl existed;
    // `init` records it explicitly.
    const webUrl = (flags.webUrl || process.env.HACKERME_WEB_URL || profileConfig?.webUrl || (0, weblinks_1.inferWebUrl)(rawApiUrl)).replace(/\/+$/, '');
    const timeoutMs = resolveTimeout(flags.timeout);
    const output = resolveOutputOptions(flags);
    const verbose = flags.verbose === true;
    (0, output_1.configureOutput)(output);
    const apiUrl = (0, config_1.normalizeApiUrl)(rawApiUrl);
    /* Sweep dead credentials once per invocation. Cheap (it only writes when
       something actually expired) and it means a stale grant cannot outlive its
       usefulness just because the user never ran a stepup command again. */
    try {
        (0, credentials_1.pruneExpiredCredentials)(profile);
    }
    catch {
        // Never fail a command over housekeeping.
    }
    return {
        profile,
        apiUrl,
        webUrl,
        timezone,
        timeoutMs,
        json: output.json,
        verbose,
        quiet: output.quiet,
        profileConfig,
        client: new http_1.ApiClient({ apiUrl, timezone, timeoutMs, verbose }),
    };
}
/**
 * The credential for this profile — a password session or an API key.
 *
 * Every command goes through here, so teaching this one function about keys is
 * what makes the whole CLI key-capable. The key is checked first: a profile
 * holds one identity, and storing a key clears the session, so if a key is
 * present it is definitively the one to use.
 */
function requireCredential(ctx) {
    const { apiKey, session } = (0, credentials_1.getProfileCredentials)(ctx.profile);
    if (apiKey?.key) {
        return { kind: 'apiKey', token: apiKey.key, apiKey };
    }
    return { kind: 'session', token: requireSession(ctx).token, session: requireSession(ctx) };
}
/**
 * Turn a credential into the request fields that carry it.
 *
 * Spread into an ApiClient request so callers never have to remember which
 * header a key uses versus a session: `...credHeaders(cred)`.
 */
function credHeaders(cred) {
    return cred.kind === 'apiKey' ? { apiKey: cred.token } : { token: cred.token };
}
/**
 * The stored session for this profile, or a typed failure telling the caller to
 * log in. Expiry is checked locally from the JWT `exp` so an expired session
 * reports the right thing instead of a bare 401 round trip.
 */
function requireSession(ctx) {
    const { session, apiKey } = (0, credentials_1.getProfileCredentials)(ctx.profile);
    if (!session?.token) {
        throw (0, errors_1.localError)('NOT_LOGGED_IN', apiKey
            ? `Profile "${ctx.profile}" is authenticated by API key, and this action requires a password session.`
            : `Not logged in on profile "${ctx.profile}".`, errors_1.ExitCode.AuthRequired, ['hackerme login'], { profile: ctx.profile, has_api_key: !!apiKey });
    }
    if ((0, credentials_1.isSessionExpired)(session)) {
        throw (0, errors_1.localError)('SESSION_EXPIRED', `Session for profile "${ctx.profile}" expired${session.expiresAt ? ` on ${new Date(session.expiresAt).toISOString()}` : ''}.`, errors_1.ExitCode.AuthRequired, ['hackerme login'], { profile: ctx.profile, expired_at: session.expiresAt });
    }
    return session;
}
//# sourceMappingURL=context.js.map