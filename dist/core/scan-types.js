"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isTerminal = exports.TERMINAL_STATUSES = exports.SCAN_TYPE_TYPICAL_SECONDS = exports.SCAN_TYPE_SUMMARY = exports.SCAN_TYPES = void 0;
exports.typicalDuration = typicalDuration;
exports.isScanType = isScanType;
exports.assertScanType = assertScanType;
const errors_1 = require("./errors");
/*
 * Scan tiers, mirroring the API's whitelist.
 *
 * Validated here so a typo costs nothing: the API would reject it anyway, but
 * only after a round trip, and the local list lets --help say what is available.
 * Prices are NOT hardcoded - they come from GET /api/billing/config, because
 * they are configurable per deployment and a stale number here would be a lie
 * about what the user is about to spend.
 */
exports.SCAN_TYPES = ['quick', 'standard', 'deep', 'easm', 'agentic', 'pentest'];
/** Roughly what each tier does. Not authoritative on price or duration. */
exports.SCAN_TYPE_SUMMARY = {
    quick: 'fast surface check - headers, TLS, obvious exposures',
    standard: 'the default - broad vulnerability sweep',
    deep: 'thorough crawl and deeper probing',
    easm: 'external attack surface - subdomains and exposed assets',
    agentic: 'AI-driven exploration, follows leads a fixed scan cannot',
    pentest: 'the full multi-agent pentest, with exploit proof',
};
/**
 * How long each tier usually runs, in seconds. Display only: it sizes the
 * progress bar in `scan watch` and the "typical" column in `scan types`, and is
 * never used to decide anything. quick/standard/deep are the scan engine's own
 * target durations (orchestrator.py); the rest are the web app's estimates.
 */
exports.SCAN_TYPE_TYPICAL_SECONDS = {
    quick: 90,
    standard: 360,
    deep: 1200,
    easm: 480,
    agentic: 900,
    pentest: 1800,
};
/** `~90s`, `~6 min` - a typical duration, deliberately imprecise. */
function typicalDuration(type) {
    const s = isScanType(type) ? exports.SCAN_TYPE_TYPICAL_SECONDS[type] : undefined;
    if (!s)
        return null;
    return s < 120 ? `~${s}s` : `~${Math.round(s / 60)} min`;
}
function isScanType(v) {
    return exports.SCAN_TYPES.includes(v);
}
function assertScanType(v) {
    if (!isScanType(v)) {
        throw (0, errors_1.localError)('INVALID_SCAN_TYPE', `Unknown scan type "${v}". Valid types: ${exports.SCAN_TYPES.join(', ')}`, errors_1.ExitCode.Usage, [], { scan_type: v, valid: [...exports.SCAN_TYPES] });
    }
    return v;
}
/** Terminal scan states - nothing further will happen to the scan. */
exports.TERMINAL_STATUSES = ['complete', 'failed', 'cancelled'];
const isTerminal = (status) => exports.TERMINAL_STATUSES.includes(String(status));
exports.isTerminal = isTerminal;
//# sourceMappingURL=scan-types.js.map