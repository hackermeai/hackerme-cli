"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SENSITIVE_SCOPES = void 0;
exports.scopeNames = scopeNames;
exports.parseScope = parseScope;
exports.scopeAction = scopeAction;
const errors_1 = require("./errors");
exports.SENSITIVE_SCOPES = {
    change_userinfo: { resource: false, action: 'change your account details' },
    view_report: { resource: true, action: 'open a protected security report' },
    generate_api_key: { resource: false, action: 'generate a new API key' },
    set_password: { resource: false, action: 'set a password for your account' },
};
/** Human-readable list for help text and error messages. */
function scopeNames() {
    return Object.entries(exports.SENSITIVE_SCOPES).map(([name, def]) => def.resource ? `${name}:<id>` : name);
}
/**
 * Validate a scope string locally. Throws a usage error rather than returning
 * null, because every caller would otherwise write the same throw.
 */
function parseScope(raw) {
    const value = String(raw ?? '').trim();
    if (!value) {
        throw (0, errors_1.localError)('INVALID_SCOPE', `A scope is required. Known scopes: ${scopeNames().join(', ')}`, errors_1.ExitCode.Usage);
    }
    const idx = value.indexOf(':');
    const base = idx === -1 ? value : value.slice(0, idx);
    const resourceId = idx === -1 ? undefined : value.slice(idx + 1);
    const def = exports.SENSITIVE_SCOPES[base];
    if (!def) {
        throw (0, errors_1.localError)('INVALID_SCOPE', `Unknown scope "${base}". Known scopes: ${scopeNames().join(', ')}`, errors_1.ExitCode.Usage, [], { scope: value, known: scopeNames() });
    }
    if (def.resource) {
        // All resource-bound scopes address integer ids. Catching this here means a
        // mistyped id fails instantly instead of after an SMS has been sent.
        if (!resourceId || !/^\d+$/.test(resourceId)) {
            throw (0, errors_1.localError)('INVALID_SCOPE', `Scope "${base}" must name a resource, e.g. ${base}:42`, errors_1.ExitCode.Usage, [], { scope: value });
        }
        return { base, resourceId, scope: `${base}:${resourceId}` };
    }
    if (resourceId !== undefined) {
        throw (0, errors_1.localError)('INVALID_SCOPE', `Scope "${base}" is not bound to a resource - drop the ":${resourceId}"`, errors_1.ExitCode.Usage, [], { scope: value });
    }
    return { base, scope: base };
}
/** What the SMS will say this code authorizes. */
function scopeAction(base) {
    return exports.SENSITIVE_SCOPES[base]?.action ?? 'confirm a sensitive action';
}
//# sourceMappingURL=scopes.js.map