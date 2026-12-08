import { HackerMeError, ExitCode } from './errors';
export interface OutputOptions {
    json: boolean;
    color: boolean;
    quiet: boolean;
}
export declare function configureOutput(next: OutputOptions): void;
export declare function outputOptions(): OutputOptions;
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
export declare function initialOutputOptions(argv?: string[]): OutputOptions;
/**
 * Whether colour is on. `--no-color` and NO_COLOR always win; FORCE_COLOR turns
 * it on without a terminal (for previews, CI logs that render ANSI, and
 * screenshots); otherwise it follows whether a person is watching stderr.
 */
export declare function colorAllowed(flagAllows: boolean): boolean;
export declare const bold: (s: string) => string;
export declare const dim: (s: string) => string;
export declare const red: (s: string) => string;
export declare const green: (s: string) => string;
export declare const yellow: (s: string) => string;
export declare const cyan: (s: string) => string;
/** Informational line. Suppressed by --quiet. Always stderr. */
export declare function info(message: string): void;
/** Warning. Survives --quiet (a warning nobody sees is not a warning). Always stderr. */
export declare function warn(message: string): void;
/**
 * Warn at most once per key for the life of the process.
 *
 * The credential store is read several times in a single command (resolve the
 * session, then write the refreshed copy back), and a file-permissions warning
 * repeated on each read reads like several distinct problems.
 */
export declare function warnOnce(key: string, message: string): void;
/** Success. `data` is the machine payload; `human` renders the same thing for a person. */
export declare function ok(data: unknown, human?: () => void): void;
/**
 * Render a failure and return the exit code. Never exits by itself — the caller
 * decides, which keeps this usable from tests.
 */
export declare function fail(err: HackerMeError): ExitCode;
/** Aligned key/value block for human output. Prefer `kv` from ./ui in new code. */
export declare function keyValue(rows: Array<[string, string]>): void;
