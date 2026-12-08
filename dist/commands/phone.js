"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerPhone = registerPhone;
const context_1 = require("../core/context");
const credentials_1 = require("../core/credentials");
const step_up_1 = require("../core/step-up");
const errors_1 = require("../core/errors");
const output_1 = require("../core/output");
const prompt_1 = require("../core/prompt");
const ui_1 = require("../core/ui");
const UNLOCKED = 'high and critical finding detail for domains you own';
function registerPhone(program) {
    const phone = program
        .command('phone')
        .description('Add and verify the phone number used for SMS codes');
    phone
        .command('set')
        .description('Set or replace your phone number and send a verification code')
        .requiredOption('--phone <number>', 'phone number in international form, e.g. +972501234567')
        .option('--login-otp', 'require an SMS code at sign-in once this number is verified')
        .option('--otp-protected-reports', 'require an SMS code to open reports with critical or high findings')
        .option('--no-send', 'do not send the verification code yet')
        .addHelpText('after', [
        '',
        'Replacing an ALREADY-VERIFIED number needs SMS confirmation on the CURRENT',
        'number first, because it moves where future codes are delivered:',
        '  hackerme stepup request --scope change_userinfo',
        '  hackerme stepup verify  --scope change_userinfo --code <code>',
        '  hackerme phone set --phone +972501234567',
    ].join('\n'))
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const session = (0, context_1.requireSession)(ctx);
        /* Replacing an already-verified number needs a code sent to the CURRENT
           one, proving control of the number being replaced. First-time setup
           needs nothing, so this only ever prompts when it genuinely applies.
           The spinner lives inside the attempt so it is cleared before any prompt. */
        const res = await (0, step_up_1.withStepUp)(ctx, session.token, (stepUpToken) => (0, ui_1.withSpinner)('Saving phone number…', () => ctx.client.request({
            method: 'POST',
            path: '/api/auth/phone/set',
            body: {
                phone: flags.phone,
                login_otp: !!flags.loginOtp,
                otp_protected_reports: !!flags.otpProtectedReports,
            },
            token: session.token,
            stepUpToken,
        }), (r) => `Phone number set to ${ui_1.c.bold(r.phone)}`), { scope: 'change_userinfo' });
        // Setting a phone clears phone_verified server-side and re-issues the JWT.
        (0, credentials_1.updateSessionToken)(ctx.profile, res.token);
        // Sending the code is a second call, so it can fail on its own (a 60s
        // cooldown is the common case). The number IS set either way, and saying
        // otherwise would send the user back to redo work that succeeded.
        let codeSent = false;
        let sendError;
        if (flags.send) {
            const s = (0, ui_1.spinner)('Texting a verification code…');
            try {
                await ctx.client.request({
                    method: 'POST',
                    path: '/api/auth/phone/send-code',
                    token: res.token,
                });
                codeSent = true;
                s.succeed('Verification code sent by SMS');
            }
            catch (e) {
                sendError = e;
                s.stop();
            }
        }
        /* A person who just typed their number has their phone in hand; making
           them run a second command for six digits is friction with no gain. So
           when there is someone to ask, finish the job here — the same rule login
           and the step-up flow follow. An agent (no TTY, or --json) still gets the
           two-step form, because it cannot be prompted. */
        if (codeSent && (0, prompt_1.isInteractive)() && !ctx.json) {
            const code = (await (0, prompt_1.promptText)('SMS code')).trim();
            if (code) {
                const verified = await (0, ui_1.withSpinner)('Checking code…', () => ctx.client.request({
                    method: 'POST',
                    path: '/api/auth/phone/verify',
                    body: { code },
                    token: res.token,
                }), 'Phone verified');
                (0, credentials_1.updateSessionToken)(ctx.profile, verified.token, verified.user);
                (0, output_1.ok)({ phone: res.phone, verified: true, applied: verified.applied ?? null, user: verified.user ?? null }, () => (0, ui_1.print)(verifiedBlock(res.phone, verified.applied)));
                return;
            }
            (0, ui_1.note)('No code entered. The number is saved but not verified yet.');
        }
        const next = codeSent
            ? ['hackerme phone verify --code <6-digit-code>']
            : ['hackerme phone send-code', 'hackerme phone verify --code <6-digit-code>'];
        (0, output_1.ok)({
            phone: res.phone,
            code_sent: codeSent,
            pending: {
                login_otp: !!flags.loginOtp,
                otp_protected_reports: !!flags.otpProtectedReports,
            },
            ...(sendError ? { send_error: sendError.toPayload() } : {}),
            next,
        }, () => {
            const retry = sendError?.details?.retry_after_seconds;
            const pending = `${ui_1.c.warning(ui_1.sym.pending)} pending`;
            (0, ui_1.print)((0, ui_1.kv)([
                ['Phone', `${res.phone}  ${(0, ui_1.statusText)('unverified')}`],
                sendError && ['Code', `${ui_1.c.warning(`${ui_1.sym.warn} not sent`)} ${ui_1.c.muted(`· ${typeof retry === 'number' ? `retry in ${retry}s` : sendError.message}`)}`],
                !flags.send && ['Code', ui_1.c.muted('not sent (--no-send)')],
                !!flags.loginOtp && ['Sign-in', `${pending} ${ui_1.c.muted('· SMS code required once verified')}`],
                !!flags.otpProtectedReports && ['Reports', `${pending} ${ui_1.c.muted('· SMS code for sensitive reports once verified')}`],
                ['Unlocks', ui_1.c.muted(UNLOCKED)],
            ]), '', (0, ui_1.nextSteps)(next));
        });
    });
    phone
        .command('send-code')
        .description('Send (or re-send) the SMS verification code')
        .action(async (_flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const session = (0, context_1.requireSession)(ctx);
        const res = await (0, ui_1.withSpinner)('Texting a verification code…', () => ctx.client.request({
            method: 'POST',
            path: '/api/auth/phone/send-code',
            token: session.token,
        }), (r) => (r.alreadyVerified ? `Already verified ${ui_1.c.muted('· no code needed')}` : 'Verification code sent by SMS'));
        if (res.alreadyVerified) {
            (0, output_1.ok)({ already_verified: true }, () => { });
            return;
        }
        (0, output_1.ok)({ code_sent: true, next: ['hackerme phone verify --code <6-digit-code>'] }, () => {
            (0, ui_1.print)('', (0, ui_1.nextSteps)([['hackerme phone verify --code <6-digit-code>', 'finish setup']]));
        });
    });
    phone
        .command('verify')
        .description('Verify the SMS code and finish phone setup')
        .option('--code <code>', '6-digit code from the SMS')
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const session = (0, context_1.requireSession)(ctx);
        const code = flags.code || ((0, prompt_1.isInteractive)() ? await (0, prompt_1.promptText)('SMS code') : '');
        if (!code) {
            throw (0, errors_1.localError)('CODE_REQUIRED', 'The 6-digit SMS code is required.', errors_1.ExitCode.Usage, [
                'hackerme phone verify --code <6-digit-code>',
                'hackerme phone send-code',
            ]);
        }
        const res = await (0, ui_1.withSpinner)('Checking code…', () => ctx.client.request({
            method: 'POST',
            path: '/api/auth/phone/verify',
            body: { code: String(code).trim() },
            token: session.token,
        }), 'Phone verified');
        // phone_verified just became true; without storing the new token the CLI
        // would keep sending one that says otherwise.
        (0, credentials_1.updateSessionToken)(ctx.profile, res.token, res.user);
        (0, output_1.ok)({
            verified: true,
            applied: res.applied ?? null,
            user: res.user ?? null,
        }, () => (0, ui_1.print)(verifiedBlock(undefined, res.applied)));
    });
}
/**
 * What verifying just changed. The number is shown only where the user typed it
 * in this same command; `verify` alone never printed it and still does not.
 */
function verifiedBlock(phoneNumber, applied) {
    const on = `${ui_1.c.success(ui_1.sym.tick)} on`;
    return (0, ui_1.kv)([
        phoneNumber ? ['Phone', `${phoneNumber}  ${(0, ui_1.statusText)('verified')}`] : null,
        ['Unlocked', UNLOCKED],
        applied?.login_otp && ['Sign-in', `${on} ${ui_1.c.muted('· SMS code required')}`],
        applied?.otp_protected_reports && ['Reports', `${on} ${ui_1.c.muted('· SMS code to open sensitive reports')}`],
    ]);
}
//# sourceMappingURL=phone.js.map