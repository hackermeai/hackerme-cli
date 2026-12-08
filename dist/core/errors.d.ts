export declare enum ExitCode {
    Ok = 0,
    /** Unexpected — a bug here, or an unmapped server 5xx. */
    Unexpected = 1,
    /** Bad invocation: unknown flag, missing argument, mutually exclusive options. */
    Usage = 2,
    /** No session, expired session, or a rejected token. */
    AuthRequired = 3,
    /** Valid session, but the action needs a fresh SMS step-up for a scope. */
    StepUpRequired = 4,
    /** Not enough tokens/credits, or a plan is required. */
    PaymentRequired = 5,
    /** Throttled. Carries `retry_after_seconds` when the server supplied one. */
    RateLimited = 6,
    NotFound = 7,
    /** Authenticated and paid up, but not allowed: unverified phone/domain, blocked scan. */
    Forbidden = 8,
    /** Could not reach the API: DNS, connection refused, TLS, timeout. */
    Network = 9
}
export interface ErrorPayload {
    code: string;
    message: string;
    /** HTTP status, when the failure came from the API. */
    status?: number;
    /** Literal commands that move the user forward. Filtered to commands that exist. */
    next?: string[];
    /** Pass-through of the server's extra fields (scope, retry_after_seconds, unmet, …). */
    details?: Record<string, unknown>;
}
export declare class HackerMeError extends Error {
    readonly code: string;
    readonly status?: number;
    readonly exitCode: ExitCode;
    readonly next: string[];
    readonly details: Record<string, unknown>;
    constructor(opts: {
        code: string;
        message: string;
        status?: number;
        exitCode?: ExitCode;
        next?: string[];
        details?: Record<string, unknown>;
    });
    toPayload(): ErrorPayload;
}
/** Called by program.ts with every registered command/subcommand path. */
export declare function registerCommandNames(names: string[]): void;
/** Drop hints whose command is not registered. An empty registry disables filtering
 *  (so unit tests exercising the table see it unfiltered). */
export declare function filterToRegistered(next: string[]): string[];
/**
 * Build a HackerMeError from an API error response.
 *
 * Everything the server sent beyond `error`/`code` is preserved in `details` —
 * `scope`, `retry_after_seconds`, `unmet`, `tokens_needed`, `unverified_count`.
 * Those fields are the difference between "it failed" and a caller that can act,
 * and an allowlist here would silently drop any field added server-side later.
 */
export declare function errorFromResponse(status: number, body: any): HackerMeError;
/** A local (non-HTTP) failure: bad flags, missing session, unreadable config. */
export declare function localError(code: string, message: string, exitCode: ExitCode, next?: string[], details?: Record<string, unknown>): HackerMeError;
