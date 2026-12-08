"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.KNOWN_ENVIRONMENTS = exports.DEFAULT_PROFILE = void 0;
exports.loadConfig = loadConfig;
exports.saveConfig = saveConfig;
exports.normalizeApiUrl = normalizeApiUrl;
exports.systemTimezone = systemTimezone;
const paths_1 = require("./paths");
const errors_1 = require("./errors");
const output_1 = require("./output");
/*
 * config.json — non-secret settings only.
 *
 * Nothing here is confidential, which is the point: it can be committed to a
 * dotfiles repo, printed in a bug report, or synced between machines. Secrets
 * live exclusively in credentials.json (mode 0600). Keeping that boundary
 * absolute is what makes `hackerme status` safe to paste into a support ticket.
 */
exports.DEFAULT_PROFILE = 'default';
exports.KNOWN_ENVIRONMENTS = {
    production: 'https://hackerme.ai',
    dev: 'https://dev.hackerme.ai',
    local: 'http://localhost:3000',
};
function emptyConfig() {
    return { version: 1, defaultProfile: exports.DEFAULT_PROFILE, profiles: {} };
}
function loadConfig() {
    const perms = (0, paths_1.checkPermissions)((0, paths_1.configPath)());
    if (perms) {
        // Not secret, so not fatal - but a writable config is a way to redirect the
        // CLI at an attacker's API, so it is worth saying out loud.
        (0, output_1.warnOnce)('perms:config', `${(0, paths_1.configPath)()} has mode ${perms}; expected 600. Run: chmod 600 ${(0, paths_1.configPath)()}`);
    }
    let parsed;
    try {
        parsed = (0, paths_1.readJsonFile)((0, paths_1.configPath)());
    }
    catch (e) {
        throw (0, errors_1.localError)('CONFIG_MALFORMED', `Could not parse ${(0, paths_1.configPath)()}: ${e?.message ?? e}`, errors_1.ExitCode.Usage, ['hackerme init --force']);
    }
    if (!parsed)
        return emptyConfig();
    if (!parsed.profiles || typeof parsed.profiles !== 'object')
        return emptyConfig();
    return {
        version: 1,
        defaultProfile: parsed.defaultProfile || exports.DEFAULT_PROFILE,
        profiles: parsed.profiles,
    };
}
function saveConfig(config) {
    // 0600 even though it holds no secret: it costs nothing, and it means a future
    // field that IS sensitive cannot be leaked by a file created before the rule
    // was tightened.
    (0, paths_1.writeJsonFile)((0, paths_1.configPath)(), config, 0o600);
}
/** Normalise a base URL: absolute http(s), no trailing slash, no path of its own. */
function normalizeApiUrl(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) {
        throw (0, errors_1.localError)('INVALID_API_URL', 'API URL is empty', errors_1.ExitCode.Usage);
    }
    let url;
    try {
        url = new URL(trimmed);
    }
    catch {
        throw (0, errors_1.localError)('INVALID_API_URL', `Not a valid URL: ${trimmed} (expected e.g. https://hackerme.ai)`, errors_1.ExitCode.Usage);
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        throw (0, errors_1.localError)('INVALID_API_URL', `Unsupported scheme ${url.protocol} — use http or https`, errors_1.ExitCode.Usage);
    }
    // Plain http is fine for localhost; anywhere else it sends the bearer token in
    // clear text across the network.
    const host = url.hostname.toLowerCase();
    const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (url.protocol === 'http:' && !isLoopback) {
        throw (0, errors_1.localError)('INSECURE_API_URL', `Refusing http:// for non-loopback host "${host}" — the session token would be sent unencrypted. Use https://`, errors_1.ExitCode.Usage);
    }
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
}
/** System IANA timezone, or UTC when the runtime cannot say. */
function systemTimezone() {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    }
    catch {
        return 'UTC';
    }
}
//# sourceMappingURL=config.js.map