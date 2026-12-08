"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.credentialsPath = exports.configPath = void 0;
exports.homeDir = homeDir;
exports.ensureHomeDir = ensureHomeDir;
exports.isTooPermissive = isTooPermissive;
exports.checkPermissions = checkPermissions;
exports.writeJsonFile = writeJsonFile;
exports.readJsonFile = readJsonFile;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_fs_1 = __importDefault(require("node:fs"));
/*
 * Where the CLI keeps its state.
 *
 * `HACKERME_HOME` wins outright — it is what the test suite uses to get a
 * throwaway directory, and what lets a user park the whole thing on an encrypted
 * volume. Otherwise `~/.hackerme`, which is what `gh`, `gcloud` and Claude Code
 * all settle on: XDG is respected by many tools for *config*, but credentials
 * conventionally live in the dotdir, and splitting the two across directories
 * buys nothing but a second place to get permissions wrong.
 */
/** Directory holding config + credentials. Not guaranteed to exist yet. */
function homeDir() {
    const override = process.env.HACKERME_HOME;
    if (override && override.trim())
        return node_path_1.default.resolve(override.trim());
    return node_path_1.default.join(node_os_1.default.homedir(), '.hackerme');
}
const configPath = () => node_path_1.default.join(homeDir(), 'config.json');
exports.configPath = configPath;
const credentialsPath = () => node_path_1.default.join(homeDir(), 'credentials.json');
exports.credentialsPath = credentialsPath;
/**
 * Create the home directory if absent, with mode 0700.
 *
 * `mkdir` mode is masked by the process umask, so a 0022 umask would turn a
 * requested 0700 into 0700 (fine) but a requested 0777 into 0755 — the explicit
 * chmod afterwards is what makes the result independent of the caller's umask.
 * Skipped on Windows, where POSIX modes are not meaningful and the directory
 * inherits the user-profile ACL instead.
 */
function ensureHomeDir() {
    const dir = homeDir();
    node_fs_1.default.mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (process.platform !== 'win32') {
        try {
            node_fs_1.default.chmodSync(dir, 0o700);
        }
        catch {
            /* best-effort: a pre-existing dir we don't own is reported by checkPermissions */
        }
    }
    return dir;
}
/** True when `mode` grants any permission to group or other (POSIX only). */
function isTooPermissive(mode) {
    return (mode & 0o077) !== 0;
}
/**
 * Warn (not throw) when a path is readable beyond its owner. Returns the octal
 * string when it is too open, else null.
 *
 * Deliberately a warning rather than a hard refusal: ssh can refuse because a
 * user with a broken key file has other ways in, whereas refusing here would
 * lock someone out of their own tooling over a umask they may not control (a
 * corporate image, a shared CI volume). Loudly telling them — on stderr, every
 * invocation — gets the file fixed without that failure mode.
 */
function checkPermissions(target) {
    if (process.platform === 'win32')
        return null;
    let st;
    try {
        st = node_fs_1.default.statSync(target);
    }
    catch {
        return null; // absent is not a permissions problem
    }
    const mode = st.mode & 0o777;
    return isTooPermissive(mode) ? mode.toString(8).padStart(3, '0') : null;
}
/**
 * Write JSON atomically with an explicit mode.
 *
 * Write-to-temp-then-rename means a crash mid-write can never leave a truncated
 * credentials file, which would log the user out and look like data loss.
 *
 * On Windows the rename can still fail with EPERM or EBUSY when a virus scanner
 * or the search indexer momentarily holds the destination open. That is a
 * transient condition, so we retry briefly and only then fall back to writing
 * in place - losing atomicity is much better than failing the command outright.
 */
function writeJsonFile(target, data, mode) {
    ensureHomeDir();
    const tmp = `${target}.${process.pid}.tmp`;
    const contents = `${JSON.stringify(data, null, 2)}\n`;
    // Mode on the temp file too: for a moment it holds the same secret, and a
    // rename cannot narrow permissions after the fact.
    node_fs_1.default.writeFileSync(tmp, contents, { mode });
    if (process.platform !== 'win32') {
        try {
            node_fs_1.default.chmodSync(tmp, mode);
        }
        catch {
            /* best effort - the mode passed to writeFileSync already applied */
        }
    }
    for (let attempt = 0;; attempt++) {
        try {
            node_fs_1.default.renameSync(tmp, target);
            return;
        }
        catch (e) {
            const transient = e?.code === 'EPERM' || e?.code === 'EBUSY' || e?.code === 'EACCES';
            if (!transient || attempt >= 5) {
                if (!transient) {
                    try {
                        node_fs_1.default.unlinkSync(tmp);
                    }
                    catch { /* nothing useful to do */ }
                    throw e;
                }
                // Out of retries: write directly rather than leave the user unable to
                // save a session at all.
                try {
                    node_fs_1.default.writeFileSync(target, contents, { mode });
                    node_fs_1.default.unlinkSync(tmp);
                    return;
                }
                catch {
                    throw e;
                }
            }
            // Busy-wait briefly; this path is rare and the delays are tiny.
            const until = Date.now() + 20 * (attempt + 1);
            while (Date.now() < until) { /* spin */ }
        }
    }
}
/** Read + parse JSON, returning null when the file is absent. Throws on malformed JSON. */
function readJsonFile(target) {
    let raw;
    try {
        raw = node_fs_1.default.readFileSync(target, 'utf8');
    }
    catch (e) {
        if (e?.code === 'ENOENT')
            return null;
        throw e;
    }
    if (!raw.trim())
        return null;
    return JSON.parse(raw);
}
//# sourceMappingURL=paths.js.map