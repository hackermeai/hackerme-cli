export interface FindingLike {
    name?: string;
    title?: string;
    severity?: unknown;
    cvss?: number | string | null;
    description?: string;
    url?: string;
    evidence?: string;
    remediation?: string;
    business_impact?: string;
    cwe?: string;
    redacted?: boolean;
    fixed?: boolean;
    [k: string]: unknown;
}
export declare function severityRank(f: FindingLike): number;
/** A copy of `findings`, worst first. Never sorts in place - the caller's array
 *  may be the payload that `--json` is about to print. */
export declare function sortBySeverity<T extends FindingLike>(findings: T[]): T[];
export declare function findingTitle(f: FindingLike): string;
/** The compact one-liner: badge, name, and the CVSS where there is one. */
export declare function findingLine(f: FindingLike): string;
/**
 * The expanded finding. Sections are omitted rather than shown empty: a
 * "How to fix it" heading over nothing tells the reader the finding is
 * incomplete when it is the section that is.
 */
export declare function findingDetail(f: FindingLike): string[];
/**
 * A list of findings: expanded, or one line each.
 *
 * Expanded output is long by nature, so the caller decides - and a list of forty
 * findings printed in full is exactly what a reader piping into `less` wants,
 * while the same list on screen is not.
 */
export declare function findingList(findings: FindingLike[], opts?: {
    detail?: boolean;
}): string[];
/** True when any finding carries something worth expanding. */
export declare function hasDetail(findings: FindingLike[]): boolean;
