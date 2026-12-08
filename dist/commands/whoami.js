"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerWhoami = registerWhoami;
const context_1 = require("../core/context");
const credentials_1 = require("../core/credentials");
const output_1 = require("../core/output");
const ui_1 = require("../core/ui");
function registerWhoami(program) {
    program
        .command('whoami')
        .description('Show the signed-in account')
        .action(async (_flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const loading = (0, ui_1.spinner)('Fetching your account');
        let res;
        try {
            res = await ctx.client.request({
                path: '/api/user/me',
                ...(0, context_1.credHeaders)(cred),
            });
        }
        finally {
            loading.stop();
        }
        const user = res.user;
        /* Refresh the cached copy so `status` reflects reality offline - plans and
           phone_verified change server-side without the CLI being involved.
           Only for a password session: an API-key profile has no Session to update,
           and inventing one would resurrect a credential the user replaced. */
        if (cred.kind === 'session') {
            (0, credentials_1.saveSession)(ctx.profile, { ...cred.session, user });
        }
        (0, output_1.ok)({ profile: ctx.profile, api_url: ctx.apiUrl, user }, () => {
            const flags = [
                user.isAdmin && (0, ui_1.badge)('ADMIN', 'brand'),
                user.impersonated && (0, ui_1.badge)('IMPERSONATED', 'warning'),
            ].filter(Boolean).join(' ');
            const identity = [user.name || null, `user ${user.id}`, user.plans?.length ? user.plans.join(', ') : null]
                .filter(Boolean)
                .join(' · ');
            const auth = cred.kind === 'apiKey'
                ? `API key ${ui_1.c.muted(`${cred.apiKey.prefix}…${cred.apiKey.last4}`)}`
                : `session ${ui_1.c.muted(cred.session.expiresAt ? `· expires ${(0, ui_1.relativeTime)(cred.session.expiresAt)}` : '')}`.trimEnd();
            const phone = user.phone
                ? `${user.phone}  ${user.phone_verified ? `${ui_1.c.success(ui_1.sym.tick)} verified` : `${ui_1.c.warning(ui_1.sym.warn)} ${ui_1.c.warning('not verified')}`}`
                : (0, ui_1.none)('not set');
            const labels = ['Profile', 'Signed in with', 'Phone', 'Two-factor', 'OTP-protected reports'];
            const w = Math.max(...labels.map((l) => l.length));
            const pad = (l) => l.padEnd(w);
            (0, ui_1.print)((0, ui_1.title)(user.email, { meta: flags || undefined, subtitle: identity }), '', (0, ui_1.kv)([
                [pad('Profile'), `${ctx.profile} ${ui_1.c.muted(`· ${ctx.apiUrl}`)}`],
                [pad('Signed in with'), auth],
            ]), '', (0, ui_1.section)('Security'), (0, ui_1.kv)([
                [pad('Phone'), phone],
                [pad('Two-factor'), onOff(user.twofa_enabled, true)],
                [pad('OTP-protected reports'), onOff(user.otp_protected_reports, false)],
            ]), !user.phone_verified && !(0, output_1.outputOptions)().quiet && '', !user.phone_verified && !(0, output_1.outputOptions)().quiet &&
                (0, ui_1.nextSteps)([
                    user.phone
                        ? ['hackerme phone send-code', 'verify it to see high & critical details']
                        : ['hackerme phone set --phone <number>', 'add one to see high & critical details'],
                ]));
        });
    });
}
/**
 * `✔ on` / `• off`. `offIsRisk` marks the settings whose absence weakens the
 * account, so only those draw a warning; an optional extra reads as neutral.
 */
function onOff(value, offIsRisk) {
    if (value)
        return `${ui_1.c.success(ui_1.sym.tick)} on`;
    return offIsRisk ? `${ui_1.c.warning(ui_1.sym.cross)} off` : `${ui_1.c.muted(ui_1.sym.dot)} ${ui_1.c.muted('off')}`;
}
//# sourceMappingURL=whoami.js.map