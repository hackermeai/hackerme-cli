"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stepUpTokenFor = void 0;
exports.registerStepUp = registerStepUp;
exports.hintStepUp = hintStepUp;
const context_1 = require("../core/context");
const credentials_1 = require("../core/credentials");
const scopes_1 = require("../core/scopes");
const errors_1 = require("../core/errors");
const output_1 = require("../core/output");
const prompt_1 = require("../core/prompt");
const ui_1 = require("../core/ui");
function registerStepUp(program) {
    const stepup = program
        .command('stepup')
        .description('Re-confirm by SMS to authorize a sensitive action')
        .addHelpText('after', `\nScopes: ${(0, scopes_1.scopeNames)().join(', ')}\n`);
    stepup
        .command('request')
        .description('Send an SMS code for a sensitive scope')
        .requiredOption('--scope <scope>', `scope to authorize (${(0, scopes_1.scopeNames)().join(', ')})`)
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const session = (0, context_1.requireSession)(ctx);
        const parsed = (0, scopes_1.parseScope)(flags.scope);
        const res = await (0, ui_1.withSpinner)('Texting a code…', () => ctx.client.request({
            method: 'POST',
            path: '/api/auth/sensitive/request',
            body: { scope: parsed.scope },
            token: session.token,
        }), 'Code sent by SMS');
        const verify = `hackerme stepup verify --scope ${parsed.scope} --code <6-digit-code>`;
        (0, output_1.ok)({
            scope: parsed.scope,
            action: (0, scopes_1.scopeAction)(parsed.base),
            expires_in_minutes: res.expires_in_minutes,
            next: [verify],
        }, () => {
            (0, ui_1.print)((0, ui_1.kv)([
                ['Authorizes', ui_1.c.bold((0, scopes_1.scopeAction)(parsed.base))],
                ['Scope', (0, ui_1.cmd)(parsed.scope)],
                ['Lasts', `${res.expires_in_minutes} minutes once verified`],
            ]), ui_1.c.muted('  If the text names a different action, don’t use the code.'), '', (0, ui_1.nextSteps)([verify]));
        });
    });
    stepup
        .command('verify')
        .description('Verify the SMS code and store the grant')
        .requiredOption('--scope <scope>', 'the scope the code was sent for')
        .option('--code <code>', '6-digit code from the SMS')
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const session = (0, context_1.requireSession)(ctx);
        const parsed = (0, scopes_1.parseScope)(flags.scope);
        const code = flags.code || ((0, prompt_1.isInteractive)() ? await (0, prompt_1.promptText)('SMS code') : '');
        if (!code) {
            throw (0, errors_1.localError)('CODE_REQUIRED', 'The 6-digit SMS code is required.', errors_1.ExitCode.Usage, [
                `hackerme stepup verify --scope ${parsed.scope} --code <6-digit-code>`,
            ]);
        }
        const res = await (0, ui_1.withSpinner)('Checking code…', () => ctx.client.request({
            method: 'POST',
            path: '/api/auth/sensitive/verify',
            body: { scope: parsed.scope, code: String(code).trim() },
            token: session.token,
        }), `Authorized ${parsed.scope}`);
        // Derive the deadline from the API's stated lifetime rather than decoding
        // the token: the server owns this policy, and it may change.
        const expiresAt = Date.now() + res.expires_in_minutes * 60_000;
        (0, credentials_1.saveStepUpGrant)(ctx.profile, { token: res.step_up_token, scope: parsed.scope, expiresAt });
        (0, output_1.ok)({
            scope: parsed.scope,
            expires_at: new Date(expiresAt).toISOString(),
            expires_in_minutes: res.expires_in_minutes,
        }, () => {
            (0, ui_1.print)((0, ui_1.kv)([
                ['Action', ui_1.c.bold((0, scopes_1.scopeAction)(parsed.base))],
                ['Expires', `${(0, ui_1.relativeTime)(expiresAt)} ${ui_1.c.muted(`· at ${(0, ui_1.shortDate)(expiresAt).slice(-5)}`)}`],
            ]), ui_1.c.muted('  Saved for this profile and sent automatically with the command that needs it.'));
        });
    });
    /* `list` and `revoke` are deliberately absent.
     *
     * `hackerme status` already reports active grants, so a second command
     * printing the same thing was one more name to learn for no new information.
     *
     * And a local `revoke` was close to dishonest: the CLI can forget a grant, but
     * the token the server issued stays valid until it expires either way. A
     * command that reads as "revoked" while the credential still works is worse
     * than no command. Grants last minutes, and any sensitive action consumes the
     * one it used.
     */
}
// Moved to core/step-up.ts, which also owns the interactive flow. Re-exported
// so existing imports keep working.
var step_up_1 = require("../core/step-up");
Object.defineProperty(exports, "stepUpTokenFor", { enumerable: true, get: function () { return step_up_1.stepUpTokenFor; } });
/** Reminder that an action needs a grant, for human output. */
function hintStepUp(scope) {
    (0, output_1.info)(`${ui_1.c.warning(ui_1.sym.warn)} ${ui_1.c.bold(scope)} needs SMS confirmation`);
    (0, output_1.info)(`  ${ui_1.c.accent(ui_1.sym.pointer)} ${(0, ui_1.cmd)(`hackerme stepup request --scope ${scope}`)}`);
}
//# sourceMappingURL=stepup.js.map