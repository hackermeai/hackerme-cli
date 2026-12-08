"use strict";
/*
 * The machine-facing error contract.
 *
 * An agent driving this CLI recovers from failure only if the failure says what
 * to do next. Every error therefore carries a stable `code`, a process exit code
 * grouping it by *kind*, and `next` — literal commands to run. That turns
 * recovery into something the CLI asserts rather than something the model has to
 * infer from prose.
 *
 * The `code` values are the API's own, not a parallel vocabulary invented
 * here. One name for one condition,
 * end to end.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.HackerMeError = exports.ExitCode = void 0;
exports.registerCommandNames = registerCommandNames;
exports.filterToRegistered = filterToRegistered;
exports.errorFromResponse = errorFromResponse;
exports.localError = localError;
var ExitCode;
(function (ExitCode) {
    ExitCode[ExitCode["Ok"] = 0] = "Ok";
    /** Unexpected — a bug here, or an unmapped server 5xx. */
    ExitCode[ExitCode["Unexpected"] = 1] = "Unexpected";
    /** Bad invocation: unknown flag, missing argument, mutually exclusive options. */
    ExitCode[ExitCode["Usage"] = 2] = "Usage";
    /** No session, expired session, or a rejected token. */
    ExitCode[ExitCode["AuthRequired"] = 3] = "AuthRequired";
    /** Valid session, but the action needs a fresh SMS step-up for a scope. */
    ExitCode[ExitCode["StepUpRequired"] = 4] = "StepUpRequired";
    /** Not enough tokens/credits, or a plan is required. */
    ExitCode[ExitCode["PaymentRequired"] = 5] = "PaymentRequired";
    /** Throttled. Carries `retry_after_seconds` when the server supplied one. */
    ExitCode[ExitCode["RateLimited"] = 6] = "RateLimited";
    ExitCode[ExitCode["NotFound"] = 7] = "NotFound";
    /** Authenticated and paid up, but not allowed: unverified phone/domain, blocked scan. */
    ExitCode[ExitCode["Forbidden"] = 8] = "Forbidden";
    /** Could not reach the API: DNS, connection refused, TLS, timeout. */
    ExitCode[ExitCode["Network"] = 9] = "Network";
})(ExitCode || (exports.ExitCode = ExitCode = {}));
class HackerMeError extends Error {
    code;
    status;
    exitCode;
    next;
    details;
    constructor(opts) {
        super(opts.message);
        this.name = 'HackerMeError';
        this.code = opts.code;
        this.status = opts.status;
        this.exitCode = opts.exitCode ?? ExitCode.Unexpected;
        this.next = opts.next ?? [];
        this.details = opts.details ?? {};
    }
    toPayload() {
        const payload = { code: this.code, message: this.message };
        if (this.status !== undefined)
            payload.status = this.status;
        const next = filterToRegistered(this.next);
        if (next.length)
            payload.next = next;
        if (Object.keys(this.details).length)
            payload.details = this.details;
        return payload;
    }
}
exports.HackerMeError = HackerMeError;
/* ── Which commands actually exist ────────────────────────────────────────────
 * The mapping table below is written against the FINISHED command set, because
 * that is where each condition genuinely leads. But the CLI ships a step at a
 * time, and a hint naming a command that does not exist yet is worse than no
 * hint — an agent will run it and get a usage error, having burned a turn.
 *
 * program.ts registers the real command names at startup; hints are filtered
 * against that set on the way out. So the table can be written once, in full,
 * and each entry starts working the moment its command lands. */
const registered = new Set();
/** Called by program.ts with every registered command/subcommand path. */
function registerCommandNames(names) {
    for (const n of names)
        registered.add(n);
}
/** Drop hints whose command is not registered. An empty registry disables filtering
 *  (so unit tests exercising the table see it unfiltered). */
function filterToRegistered(next) {
    if (!registered.size)
        return next;
    return next.filter((cmd) => {
        const words = cmd.replace(/^hackerme\s+/, '').split(/\s+/);
        // Try longest-prefix first: "auth resend-verification" before "auth".
        for (let i = words.length; i > 0; i--) {
            const candidate = words.slice(0, i).join(' ');
            if (candidate.startsWith('-'))
                continue;
            if (registered.has(candidate))
                return true;
        }
        return false;
    });
}
const CODE_MAP = {
    // ── auth ──
    TWOFA_REQUIRED: {
        exitCode: ExitCode.AuthRequired,
        next: () => ['hackerme login --otp <6-digit-code>'],
    },
    EMAIL_NOT_VERIFIED: {
        exitCode: ExitCode.Forbidden,
        next: (d) => [`hackerme auth resend-verification --email ${d.email ?? '<email>'}`],
    },
    EMAIL_EXISTS: {
        exitCode: ExitCode.Usage,
        next: () => ['hackerme login'],
    },
    INVALID_API_KEY: { exitCode: ExitCode.AuthRequired, next: () => ['hackerme login'] },
    // ── step-up (sensitive scopes) ──
    SENSITIVE_SCOPE_REQUIRED: {
        exitCode: ExitCode.StepUpRequired,
        next: (d) => [`hackerme stepup request --scope ${d.scope ?? '<scope>'}`],
    },
    INVALID_SCOPE: { exitCode: ExitCode.Usage },
    // ── phone ──
    PHONE_REQUIRED: {
        exitCode: ExitCode.Forbidden,
        next: () => ['hackerme phone set --phone <e164>'],
    },
    PHONE_NOT_VERIFIED: {
        exitCode: ExitCode.Forbidden,
        next: () => ['hackerme phone send-code', 'hackerme phone verify --code <6-digit-code>'],
    },
    OTP_COOLDOWN: { exitCode: ExitCode.RateLimited },
    // ── billing ──
    // Buying is never done by the CLI: it hands over a link and the user pays in
    // their own browser. So the recovery is a page to open, not a command to run.
    INSUFFICIENT_TOKENS: {
        exitCode: ExitCode.PaymentRequired,
        next: () => ['hackerme open buy-tokens'],
    },
    RECURRING_REQUIRES_PLAN: {
        exitCode: ExitCode.Forbidden,
        next: () => ['hackerme schedules', 'hackerme open plans'],
    },
    ALREADY_PROTECTED: { exitCode: ExitCode.Usage, next: () => ['hackerme protection list'] },
    FREE_LIMIT_REACHED: {
        exitCode: ExitCode.Forbidden,
        next: () => ['hackerme protection list', 'hackerme open protection'],
    },
    // ── scans / domains ──
    SCAN_BLOCKED: {
        exitCode: ExitCode.Forbidden,
        next: () => ['hackerme domain list', 'hackerme domain verify <domain>'],
    },
    INVALID_DOMAIN: { exitCode: ExitCode.Usage },
    // ── protection ──
    PATH_NOT_ALLOWED: { exitCode: ExitCode.Usage },
};
/** Fallback grouping when the body carried no recognised `code`. */
function exitCodeForStatus(status) {
    if (status === 401)
        return ExitCode.AuthRequired;
    if (status === 402)
        return ExitCode.PaymentRequired;
    if (status === 403)
        return ExitCode.Forbidden;
    if (status === 404)
        return ExitCode.NotFound;
    if (status === 429)
        return ExitCode.RateLimited;
    if (status === 400 || status === 409 || status === 422)
        return ExitCode.Usage;
    return ExitCode.Unexpected;
}
/**
 * Build a HackerMeError from an API error response.
 *
 * Everything the server sent beyond `error`/`code` is preserved in `details` —
 * `scope`, `retry_after_seconds`, `unmet`, `tokens_needed`, `unverified_count`.
 * Those fields are the difference between "it failed" and a caller that can act,
 * and an allowlist here would silently drop any field added server-side later.
 */
function errorFromResponse(status, body) {
    const code = typeof body?.code === 'string' ? body.code : `HTTP_${status}`;
    const message = (typeof body?.error === 'string' && body.error) ||
        (typeof body?.message === 'string' && body.message) ||
        `Request failed with status ${status}`;
    const details = {};
    if (body && typeof body === 'object') {
        for (const [k, v] of Object.entries(body)) {
            if (k === 'error' || k === 'code' || k === 'message')
                continue;
            details[k] = v;
        }
    }
    const mapping = CODE_MAP[code];
    // 401 is authoritative regardless of the body: the token is no good, and the
    // only move is to log in again.
    const unauthenticated = status === 401;
    return new HackerMeError({
        code,
        message,
        status,
        exitCode: unauthenticated
            ? ExitCode.AuthRequired
            : mapping?.exitCode ?? exitCodeForStatus(status),
        next: unauthenticated && !mapping ? ['hackerme login'] : mapping?.next?.(body ?? {}) ?? [],
        details,
    });
}
/** A local (non-HTTP) failure: bad flags, missing session, unreadable config. */
function localError(code, message, exitCode, next = [], details = {}) {
    return new HackerMeError({ code, message, exitCode, next, details });
}
//# sourceMappingURL=errors.js.map