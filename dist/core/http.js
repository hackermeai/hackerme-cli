"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiClient = void 0;
exports.redactHeaders = redactHeaders;
exports.redactBody = redactBody;
const errors_1 = require("./errors");
/** Header names whose values must never reach a log. */
const SENSITIVE_HEADERS = new Set(['authorization', 'x-step-up-token', 'x-api-key', 'cookie']);
/** Body keys whose values must never reach a log. */
const SENSITIVE_KEYS = new Set([
    'password',
    'new_password',
    'current_password',
    'password_confirmation',
    'new_password_confirmation',
    'token',
    'challenge_token',
    'step_up_token',
    'api_key',
    'code',
]);
function redactHeaders(headers) {
    const out = {};
    for (const [k, v] of Object.entries(headers)) {
        out[k] = SENSITIVE_HEADERS.has(k.toLowerCase()) ? '<redacted>' : v;
    }
    return out;
}
function redactBody(body) {
    if (!body || typeof body !== 'object')
        return body;
    if (Array.isArray(body))
        return body.map(redactBody);
    const out = {};
    for (const [k, v] of Object.entries(body)) {
        out[k] = SENSITIVE_KEYS.has(k.toLowerCase())
            ? '<redacted>'
            : v && typeof v === 'object'
                ? redactBody(v)
                : v;
    }
    return out;
}
class ApiClient {
    opts;
    constructor(opts) {
        this.opts = opts;
    }
    get apiUrl() {
        return this.opts.apiUrl;
    }
    async request(req) {
        const url = new URL(this.opts.apiUrl + req.path);
        for (const [k, v] of Object.entries(req.query ?? {})) {
            if (v !== undefined && v !== null && v !== '')
                url.searchParams.set(k, String(v));
        }
        const headers = {
            accept: 'application/json',
            // Identifies the CLI in the API's request log, and is the hook for any
            // future server-side client-version gate.
            'user-agent': `hackerme-cli/${process.env.HACKERME_CLI_VERSION ?? '0.1.0'}`,
            'x-timezone': this.opts.timezone,
            ...req.headers,
        };
        /* A key goes in X-Api-Key rather than Authorization. Both are accepted by
           the API, but the dedicated header is unambiguous — `Bearer` carries a JWT
           on most requests, and the server has to discriminate on the `hm_` prefix
           when it doesn't. */
        if (req.apiKey)
            headers['x-api-key'] = req.apiKey;
        else if (req.token)
            headers.authorization = `Bearer ${req.token}`;
        if (req.stepUpToken)
            headers['x-step-up-token'] = req.stepUpToken;
        let payload;
        if (req.body !== undefined) {
            headers['content-type'] = 'application/json';
            payload = JSON.stringify(req.body);
        }
        const method = req.method ?? 'GET';
        if (this.opts.verbose) {
            process.stderr.write(`→ ${method} ${url.toString()}\n`);
            process.stderr.write(`  headers: ${JSON.stringify(redactHeaders(headers))}\n`);
            if (req.body !== undefined) {
                process.stderr.write(`  body: ${JSON.stringify(redactBody(req.body))}\n`);
            }
        }
        // AbortSignal.timeout would be terser, but an explicit controller lets the
        // finally-clear run on the success path too — an un-cleared timer keeps the
        // event loop alive and the process hangs after printing its result.
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.opts.timeoutMs);
        let res;
        try {
            res = await fetch(url, {
                method,
                headers,
                body: payload,
                signal: controller.signal,
            });
        }
        catch (e) {
            if (e?.name === 'AbortError') {
                throw (0, errors_1.localError)('TIMEOUT', `Request to ${url.host} timed out after ${this.opts.timeoutMs}ms`, errors_1.ExitCode.Network, ['hackerme status --check'], { url: url.toString(), timeout_ms: this.opts.timeoutMs });
            }
            const cause = e?.cause?.code ?? e?.code ?? e?.message ?? 'unknown';
            throw (0, errors_1.localError)('NETWORK_ERROR', `Could not reach ${url.host} (${cause}). Check the API URL and your connection.`, errors_1.ExitCode.Network, ['hackerme status'], { url: url.toString(), cause: String(cause) });
        }
        finally {
            clearTimeout(timer);
        }
        if (this.opts.verbose)
            process.stderr.write(`← ${res.status} ${res.statusText}\n`);
        const text = await res.text();
        let body = undefined;
        if (text) {
            try {
                body = JSON.parse(text);
            }
            catch {
                // A non-JSON body from a JSON API usually means something in FRONT of it
                // answered - nginx, a proxy, a captive portal, or a rate limiter.
                //
                // The status still classifies the failure, so it is mapped exactly as a
                // JSON error would be. Doing otherwise mis-sorted real, recoverable
                // conditions as "unexpected": express-rate-limit answers 429 with plain
                // text, which used to surface as exit 1 instead of exit 6, telling a
                // caller to give up when it should have waited.
                if (!res.ok) {
                    const snippet = text.trim().slice(0, 200);
                    const synthetic = {
                        error: snippet || `Request failed with status ${res.status}`,
                        non_json_response: true,
                    };
                    // express-rate-limit and most proxies say how long to wait; without
                    // this the caller has no basis for choosing a delay.
                    const retryAfter = Number(res.headers.get('retry-after'));
                    if (Number.isFinite(retryAfter) && retryAfter > 0) {
                        synthetic.retry_after_seconds = retryAfter;
                    }
                    const err = (0, errors_1.errorFromResponse)(res.status, synthetic);
                    // A 5xx behind a proxy is closer to "the API is unreachable" than to a
                    // bug in this program.
                    if (res.status >= 500) {
                        throw (0, errors_1.localError)(err.code, err.message, errors_1.ExitCode.Network, err.next, err.details);
                    }
                    throw err;
                }
                throw (0, errors_1.localError)('NON_JSON_RESPONSE', `Expected JSON from ${url.host} but got ${res.headers.get('content-type') ?? 'unknown'}`, errors_1.ExitCode.Unexpected, [], { snippet: text.slice(0, 200) });
            }
        }
        if (!res.ok)
            throw (0, errors_1.errorFromResponse)(res.status, body);
        return body;
    }
}
exports.ApiClient = ApiClient;
//# sourceMappingURL=http.js.map