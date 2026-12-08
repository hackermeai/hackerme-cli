/** Directory holding config + credentials. Not guaranteed to exist yet. */
export declare function homeDir(): string;
export declare const configPath: () => string;
export declare const credentialsPath: () => string;
/**
 * Create the home directory if absent, with mode 0700.
 *
 * `mkdir` mode is masked by the process umask, so a 0022 umask would turn a
 * requested 0700 into 0700 (fine) but a requested 0777 into 0755 — the explicit
 * chmod afterwards is what makes the result independent of the caller's umask.
 * Skipped on Windows, where POSIX modes are not meaningful and the directory
 * inherits the user-profile ACL instead.
 */
export declare function ensureHomeDir(): string;
/** True when `mode` grants any permission to group or other (POSIX only). */
export declare function isTooPermissive(mode: number): boolean;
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
export declare function checkPermissions(target: string): string | null;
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
export declare function writeJsonFile(target: string, data: unknown, mode: number): void;
/** Read + parse JSON, returning null when the file is absent. Throws on malformed JSON. */
export declare function readJsonFile<T>(target: string): T | null;
