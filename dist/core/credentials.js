"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadCredentials = loadCredentials;
exports.saveCredentials = saveCredentials;
exports.getProfileCredentials = getProfileCredentials;
exports.saveApiKey = saveApiKey;
exports.clearApiKey = clearApiKey;
exports.saveSession = saveSession;
exports.updateSessionToken = updateSessionToken;
exports.saveStepUpGrant = saveStepUpGrant;
exports.getStepUpGrant = getStepUpGrant;
exports.listStepUpGrants = listStepUpGrants;
exports.pruneExpiredCredentials = pruneExpiredCredentials;
exports.clearStepUpGrants = clearStepUpGrants;
exports.savePending2fa = savePending2fa;
exports.clearPending2fa = clearPending2fa;
exports.clearSession = clearSession;
exports.clearAllSessions = clearAllSessions;
exports.decodeJwtExpiry = decodeJwtExpiry;
exports.isSessionExpired = isSessionExpired;
const node_fs_1 = __importDefault(require("node:fs"));
const paths_1 = require("./paths");
const errors_1 = require("./errors");
const output_1 = require("./output");
function emptyCredentials() {
    return { version: 1, profiles: {} };
}
/**
 * Load the credentials file.
 *
 * A too-permissive file is a loud warning rather than a refusal — see the note
 * on checkPermissions in paths.ts. The warning goes to stderr so it can never
 * corrupt `--json` output on stdout.
 */
function loadCredentials() {
    const perms = (0, paths_1.checkPermissions)((0, paths_1.credentialsPath)());
    if (perms) {
        (0, output_1.warnOnce)(`perms:credentials`, `${(0, paths_1.credentialsPath)()} has mode ${perms}; it holds your session token and should be 600.\n` +
            `         Run: chmod 600 ${(0, paths_1.credentialsPath)()}`);
    }
    let parsed;
    try {
        parsed = (0, paths_1.readJsonFile)((0, paths_1.credentialsPath)());
    }
    catch (e) {
        throw (0, errors_1.localError)('CREDENTIALS_MALFORMED', `Could not parse ${(0, paths_1.credentialsPath)()}: ${e?.message ?? e}`, errors_1.ExitCode.Usage, ['hackerme logout --all']);
    }
    if (!parsed || !parsed.profiles || typeof parsed.profiles !== 'object')
        return emptyCredentials();
    return { version: 1, profiles: parsed.profiles };
}
function saveCredentials(creds) {
    (0, paths_1.writeJsonFile)((0, paths_1.credentialsPath)(), creds, 0o600);
}
function getProfileCredentials(profile) {
    return loadCredentials().profiles[profile] ?? {};
}
function mutateProfile(profile, fn) {
    const creds = loadCredentials();
    const entry = creds.profiles[profile] ?? {};
    fn(entry);
    creds.profiles[profile] = entry;
    saveCredentials(creds);
}
/**
 * Store an API key, replacing any session.
 *
 * A profile holds ONE identity. Leaving a session behind would mean two
 * credentials for the same profile with no rule about which wins, and the answer
 * would differ per command — so signing in with a key signs you out of the
 * password session, and vice versa.
 */
function saveApiKey(profile, apiKey) {
    mutateProfile(profile, (p) => {
        p.apiKey = apiKey;
        delete p.session;
        delete p.pending2fa;
        delete p.stepUp;
    });
}
function clearApiKey(profile) {
    const creds = loadCredentials();
    if (!creds.profiles[profile]?.apiKey)
        return false;
    delete creds.profiles[profile].apiKey;
    saveCredentials(creds);
    return true;
}
function saveSession(profile, session) {
    // A completed login supersedes any half-finished one. Leaving the challenge
    // behind would let a stale `--otp` attempt resurrect an older login attempt.
    mutateProfile(profile, (p) => {
        p.session = session;
        // Signing in with a password supersedes a stored key, for the same
        // one-identity-per-profile reason as saveApiKey.
        delete p.apiKey;
        delete p.pending2fa;
        // Step-up grants belong to the session that earned them. A new login is a
        // new session, so carrying them over would let a grant proved by one sign-in
        // authorize an action under another.
        delete p.stepUp;
    });
}
/**
 * Replace the stored token while keeping everything else about the session.
 *
 * Several API calls (setting a phone, verifying it) re-issue the JWT because
 * claims such as `phone_verified` changed. Failing to store the new one leaves
 * the CLI holding a token that asserts the OLD claims - the user verifies a
 * phone and the CLI still believes they have not.
 */
function updateSessionToken(profile, token, user) {
    mutateProfile(profile, (p) => {
        if (!p.session)
            return;
        p.session.token = token;
        p.session.expiresAt = decodeJwtExpiry(token);
        if (user)
            p.session.user = user;
    });
}
/* ── step-up grants ─────────────────────────────────────────────────────────── */
function saveStepUpGrant(profile, grant) {
    mutateProfile(profile, (p) => {
        p.stepUp = { ...pruneGrants(p.stepUp), [grant.scope]: grant };
    });
}
/** Drop every grant whose deadline has passed. */
function pruneGrants(grants, now = Date.now()) {
    const kept = {};
    for (const [scope, g] of Object.entries(grants ?? {})) {
        if (g.expiresAt > now)
            kept[scope] = g;
    }
    return kept;
}
/**
 * A usable grant for `scope`, or undefined.
 *
 * Expiry is judged locally against the deadline the API stated. A grant within
 * a couple of seconds of expiring is treated as already gone: it would lose the
 * race to the server anyway, and reporting "expired, here is how to renew" beats
 * a confusing 403 from the far end.
 */
function getStepUpGrant(profile, scope, now = Date.now()) {
    const grant = getProfileCredentials(profile).stepUp?.[scope];
    if (!grant)
        return undefined;
    const SKEW_MS = 2000;
    return grant.expiresAt - SKEW_MS > now ? grant : undefined;
}
/** Every unexpired grant for a profile. */
function listStepUpGrants(profile, now = Date.now()) {
    return Object.values(pruneGrants(getProfileCredentials(profile).stepUp, now));
}
/**
 * Delete anything on disk that has expired.
 *
 * Reads used to filter expired grants in memory while leaving them in the file,
 * so a dead step-up token could sit there for hours after it stopped working -
 * invisible to `stepup list`, but plainly there to anyone who opened the file.
 * A credential that can never be used again has no reason to be stored, and
 * "the CLI says it is gone but the file still holds it" is exactly the kind of
 * mismatch that erodes trust in the rest of the model.
 *
 * The expired SESSION token is deliberately left alone: unlike a grant, its
 * presence is information the user wants - it is what lets `status` say "your
 * session expired, sign in again" instead of the much less useful "not signed
 * in". It is equally worthless to an attacker, since the server rejects it.
 *
 * Writes only when something was actually removed, so the common case is a
 * single small read.
 */
function pruneExpiredCredentials(profile, now = Date.now()) {
    const creds = loadCredentials();
    const entry = creds.profiles[profile];
    if (!entry)
        return 0;
    let removed = 0;
    if (entry.stepUp) {
        for (const [scope, grant] of Object.entries(entry.stepUp)) {
            if (grant.expiresAt <= now) {
                delete entry.stepUp[scope];
                removed++;
            }
        }
        if (!Object.keys(entry.stepUp).length)
            delete entry.stepUp;
    }
    // An abandoned 2FA challenge is equally dead - the API's challenge token has
    // the same deadline, so keeping it only preserves a useless secret.
    if (entry.pending2fa && entry.pending2fa.expiresAt <= now) {
        delete entry.pending2fa;
        removed++;
    }
    if (removed)
        saveCredentials(creds);
    return removed;
}
/** Forget one scope's grant, or all of them. */
function clearStepUpGrants(profile, scope) {
    mutateProfile(profile, (p) => {
        if (!p.stepUp)
            return;
        if (scope)
            delete p.stepUp[scope];
        else
            delete p.stepUp;
    });
}
function savePending2fa(profile, pending) {
    mutateProfile(profile, (p) => {
        p.pending2fa = pending;
        // Starting a new login invalidates the previous session's claim on this
        // profile: if the 2FA leg is abandoned, the user is logged out, not silently
        // left on the old account.
        delete p.session;
    });
}
function clearPending2fa(profile) {
    mutateProfile(profile, (p) => {
        delete p.pending2fa;
    });
}
/** Remove one profile's credentials. Returns false when there was nothing to clear. */
function clearSession(profile) {
    const creds = loadCredentials();
    if (!creds.profiles[profile])
        return false;
    delete creds.profiles[profile];
    saveCredentials(creds);
    return true;
}
/** Remove every profile's credentials by deleting the file outright. */
function clearAllSessions() {
    try {
        node_fs_1.default.unlinkSync((0, paths_1.credentialsPath)());
        return true;
    }
    catch (e) {
        if (e?.code === 'ENOENT')
            return false;
        throw e;
    }
}
/* ── JWT expiry ───────────────────────────────────────────────────────────────
 * The payload is decoded, NOT verified. The CLI holds no secret and is not an
 * authority on whether a token is valid — the API is. This reads `exp` only to
 * skip a round trip that is certain to 401, and to show a useful expiry in
 * `status`. A tampered token simply fails server-side, as it should. */
function decodeJwtExpiry(token) {
    const parts = token.split('.');
    if (parts.length !== 3)
        return undefined;
    try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
        const exp = Number(payload?.exp);
        return Number.isFinite(exp) ? exp * 1000 : undefined;
    }
    catch {
        return undefined;
    }
}
/** True when the stored session is absent or past its `exp`. */
function isSessionExpired(session, now = Date.now()) {
    if (!session?.token)
        return true;
    if (session.expiresAt === undefined)
        return false; // no expiry claim → let the API decide
    return session.expiresAt <= now;
}
//# sourceMappingURL=credentials.js.map