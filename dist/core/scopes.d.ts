export interface ScopeDef {
    /** True when the scope is bound to one object and written `base:<id>`. */
    resource: boolean;
    /** What the user is approving. The API names this in the SMS. */
    action: string;
}
export declare const SENSITIVE_SCOPES: Record<string, ScopeDef>;
export interface ParsedScope {
    base: string;
    resourceId?: string;
    /** Canonical form, e.g. `view_report:42`. */
    scope: string;
}
/** Human-readable list for help text and error messages. */
export declare function scopeNames(): string[];
/**
 * Validate a scope string locally. Throws a usage error rather than returning
 * null, because every caller would otherwise write the same throw.
 */
export declare function parseScope(raw: string): ParsedScope;
/** What the SMS will say this code authorizes. */
export declare function scopeAction(base: string): string;
