export declare const SCAN_TYPES: readonly ["quick", "standard", "deep", "easm", "agentic", "pentest"];
export type ScanType = (typeof SCAN_TYPES)[number];
/** Roughly what each tier does. Not authoritative on price or duration. */
export declare const SCAN_TYPE_SUMMARY: Record<ScanType, string>;
/**
 * How long each tier usually runs, in seconds. Display only: it sizes the
 * progress bar in `scan watch` and the "typical" column in `scan types`, and is
 * never used to decide anything. quick/standard/deep are the scan engine's own
 * target durations (orchestrator.py); the rest are the web app's estimates.
 */
export declare const SCAN_TYPE_TYPICAL_SECONDS: Record<ScanType, number>;
/** `~90s`, `~6 min` - a typical duration, deliberately imprecise. */
export declare function typicalDuration(type: string): string | null;
export declare function isScanType(v: string): v is ScanType;
export declare function assertScanType(v: string): ScanType;
/** Terminal scan states - nothing further will happen to the scan. */
export declare const TERMINAL_STATUSES: readonly ["complete", "failed", "cancelled"];
export declare const isTerminal: (status: string) => boolean;
