"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HackerMeError = void 0;
exports.registerLogin = registerLogin;
const context_1 = require("../core/context");
const credentials_1 = require("../core/credentials");
const errors_1 = require("../core/errors");
Object.defineProperty(exports, "HackerMeError", { enumerable: true, get: function () { return errors_1.HackerMeError; } });
const output_1 = require("../core/output");
const prompt_1 = require("../core/prompt");
const ui_1 = require("../core/ui");
/** "texted … to the phone" or "emailed … to <email>" — the words follow the method. */
function codeSentTo(pending) {
    return pending.method === 'email' ? `emailed to ${pending.email}` : `texted to the phone on ${pending.email}`;
}
/** The API's challenge token lives 10 minutes (TWOFA_CHALLENGE_TTL_MIN). */
const CHALLENGE_TTL_MS = 10 * 60 * 1000;
function registerLogin(program) {
    program
        .command('login')
        .description('Sign in and store a session for this profile')
        .option('--email <email>', 'account email')
        .option('--password-stdin', 'read the password from stdin instead of prompting')
        .option('--otp <code>', 'complete a pending two-factor login with the code (SMS or email)')
        .option('--resend-otp', 're-send the code for a pending two-factor login')
        .addHelpText('after', [
        '',
        'Why there is no --password flag:',
        '  Arguments are visible to other processes and are recorded in shell and',
        '  AI-agent transcripts. The password is prompted for, or read from stdin.',
    ].join('\n'))
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        if (flags.resendOtp)
            return resendOtp(ctx);
        if (flags.otp)
            return completeTwofa(ctx, flags.otp);
        return startLogin(ctx, flags);
    });
}
/* ── leg one: email + password ─────────────────────────────────────────────── */
async function startLogin(ctx, flags) {
    // At a terminal the password is always prompted for, so there is always a
    // short conversation to frame - and it is worth saying where it signs in to.
    if ((0, prompt_1.isInteractive)()) {
        stderrBlock(`\n${(0, ui_1.title)('Sign in to HackerMe', { subtitle: `profile ${ctx.profile} · ${ctx.apiUrl}` })}\n`);
    }
    const email = flags.email || ((0, prompt_1.isInteractive)() ? await (0, prompt_1.promptText)('Email') : '');
    if (!email) {
        throw (0, errors_1.localError)('EMAIL_REQUIRED', 'An email address is required.', errors_1.ExitCode.Usage, [
            'hackerme login --email <email>',
        ]);
    }
    const password = await (0, prompt_1.resolveSecret)(!!flags.passwordStdin, 'Password', [
        `printf %s "$PASSWORD" | hackerme login --email ${email} --password-stdin`,
    ]);
    const res = await busy('Signing in', () => ctx.client.request({
        method: 'POST',
        path: '/api/auth/login',
        body: { email, password },
    }));
    /* 2FA is mandatory on this site (Admin → Settings) and the account has no method yet.
       Setting one up means choosing a method and receiving a first code — done once, in the
       web app, which then signs this account in normally; the CLI login works after that. */
    if (res.twofa_setup_required) {
        const loginUrl = `${ctx.webUrl}/app/login`;
        throw (0, errors_1.localError)('TWOFA_SETUP_REQUIRED', `Two-factor sign-in is required for this account and is not set up yet. Set it up at ${loginUrl}, then run hackerme login again.`, errors_1.ExitCode.AuthRequired, [`hackerme login --email ${email}`], { email, methods: res.methods ?? [], url: loginUrl });
    }
    if (res.twofa_required && res.challenge_token) {
        const pending = {
            challengeToken: res.challenge_token,
            email,
            method: res.method || 'sms',
            expiresAt: Date.now() + CHALLENGE_TTL_MS,
        };
        (0, credentials_1.savePending2fa)(ctx.profile, pending);
        /* A human sitting at a terminal just typed their password; making them
           re-run a second command to type six digits is a worse experience for no
           gain. So when there IS someone to ask, ask - the same way `phone verify`
           and `stepup verify` already do.
    
           When there is not - an agent, a script, a piped password - the two-step
           flow is the only thing that can work, so the structured error stands and
           its `next` names the command that finishes the job.
    
           --json does NOT suppress this. Prompts go to stderr and JSON to stdout,
           so they never collide, and the password prompt above already behaves this
           way - suppressing only the code prompt would be incoherent. */
        if ((0, prompt_1.isInteractive)()) {
            return promptForOtp(ctx, pending);
        }
        // Not an error in the colloquial sense - the password was correct - but it
        // IS an unfinished login, and exiting non-zero is what stops a script (or an
        // agent) treating it as done. The `next` hint carries the exact command.
        throw (0, errors_1.localError)('TWOFA_REQUIRED', res.message || 'Enter the code we texted you to finish signing in.', errors_1.ExitCode.AuthRequired, ['hackerme login --otp <6-digit-code>', 'hackerme login --resend-otp'], { email, expires_in_seconds: Math.round(CHALLENGE_TTL_MS / 1000) });
    }
    if (!res.token) {
        throw (0, errors_1.localError)('UNEXPECTED_LOGIN_RESPONSE', 'The server accepted the login but returned no session token.', errors_1.ExitCode.Unexpected);
    }
    persistSession(ctx, res.token, res.user);
}
/**
 * Finish a 2FA login inline, at the terminal.
 *
 * Retries a couple of times because a mistyped digit is the common case and
 * re-running the whole login for it is absurd. The cap is deliberate and low:
 * the server allows a handful of attempts per code before burning it, so
 * looping here would spend the user's budget and then leave them with a dead
 * code. On give-up the stored challenge is still valid, so the printed command
 * genuinely works.
 */
const MAX_INLINE_OTP_ATTEMPTS = 3;
async function promptForOtp(ctx, pending) {
    (0, ui_1.step)(pending.method === 'email'
        ? `We emailed a 6-digit code to ${pending.email}.`
        : 'We texted a 6-digit code to the phone on this account.');
    for (let attempt = 1;; attempt++) {
        const code = (await (0, prompt_1.promptText)(pending.method === 'email' ? 'Email code' : 'SMS code')).trim();
        if (!code) {
            // Empty input is "I do not have it right now", not a failed attempt.
            throw (0, errors_1.localError)('TWOFA_REQUIRED', 'No code entered. Your sign-in is still waiting.', errors_1.ExitCode.AuthRequired, ['hackerme login --otp <6-digit-code>', 'hackerme login --resend-otp'], { email: pending.email });
        }
        try {
            await completeTwofa(ctx, code);
            return;
        }
        catch (e) {
            const isBadCode = e?.status === 400;
            if (!isBadCode || attempt >= MAX_INLINE_OTP_ATTEMPTS) {
                if (isBadCode) {
                    throw (0, errors_1.localError)('TWOFA_CODE_INVALID', `${e.message} Try again when you have the right code.`, errors_1.ExitCode.AuthRequired, ['hackerme login --otp <6-digit-code>', 'hackerme login --resend-otp'], { email: pending.email, attempts: attempt });
                }
                throw e;
            }
            const left = MAX_INLINE_OTP_ATTEMPTS - attempt;
            (0, output_1.warn)(`${e.message} ${ui_1.c.muted(`${left} ${left === 1 ? 'attempt' : 'attempts'} left`)}`);
        }
    }
}
/* ── leg two: the SMS code ─────────────────────────────────────────────────── */
async function completeTwofa(ctx, code) {
    const pending = requirePending(ctx);
    const res = await busy('Verifying code', () => ctx.client.request({
        method: 'POST',
        path: '/api/auth/2fa/verify',
        body: { challenge_token: pending.challengeToken, code: String(code).trim() },
    }));
    if (!res.token) {
        throw (0, errors_1.localError)('UNEXPECTED_LOGIN_RESPONSE', 'Two-factor verification succeeded but returned no session token.', errors_1.ExitCode.Unexpected);
    }
    persistSession(ctx, res.token, res.user);
}
async function resendOtp(ctx) {
    const pending = requirePending(ctx);
    await busy('Sending a new code', () => ctx.client.request({
        method: 'POST',
        path: '/api/auth/2fa/resend',
        body: { challenge_token: pending.challengeToken },
    }));
    (0, output_1.ok)({ resent: true, email: pending.email }, () => {
        (0, ui_1.success)(`New code ${codeSentTo(pending)}`);
        stderrBlock(`\n${(0, ui_1.nextSteps)([['hackerme login --otp <6-digit-code>', 'finish signing in']])}`);
    });
}
/**
 * The pending challenge for this profile, or a typed failure.
 *
 * Expiry is checked locally against the stored deadline so an abandoned login
 * says "it expired, start again" rather than relaying a bare 400 from the API.
 */
function requirePending(ctx) {
    const { pending2fa } = (0, credentials_1.getProfileCredentials)(ctx.profile);
    if (!pending2fa) {
        throw (0, errors_1.localError)('NO_PENDING_2FA', `No two-factor login is in progress on profile "${ctx.profile}".`, errors_1.ExitCode.Usage, ['hackerme login --email <email>']);
    }
    if (pending2fa.expiresAt <= Date.now()) {
        (0, credentials_1.clearPending2fa)(ctx.profile);
        throw (0, errors_1.localError)('TWOFA_CHALLENGE_EXPIRED', 'That two-factor login expired. Start again.', errors_1.ExitCode.AuthRequired, [`hackerme login --email ${pending2fa.email}`], { email: pending2fa.email });
    }
    return pending2fa;
}
/* ── shared tail ───────────────────────────────────────────────────────────── */
function persistSession(ctx, token, user) {
    const expiresAt = (0, credentials_1.decodeJwtExpiry)(token);
    (0, credentials_1.saveSession)(ctx.profile, { token, expiresAt, user, createdAt: Date.now() });
    // Say what is still gated. Phone verification is not required to use the app,
    // but it is what unlocks high/critical finding detail (highCriticalUnlocked in
    // server-side - so a user who skips it will
    // otherwise meet redacted reports with no explanation.
    if (user && user.phone_verified === false) {
        (0, output_1.warn)('phone not verified: high and critical finding details stay hidden until you verify it.');
    }
    (0, output_1.ok)({
        profile: ctx.profile,
        api_url: ctx.apiUrl,
        user: user ?? null,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
    }, () => {
        const quiet = (0, output_1.outputOptions)().quiet;
        (0, ui_1.print)(
        // Set the result apart from the prompts above it.
        (0, prompt_1.isInteractive)() && '', (0, ui_1.title)(`Signed in as ${user?.email ?? 'unknown'}`, { icon: ui_1.c.success(ui_1.sym.tick) }), '', (0, ui_1.kv)([
            user?.name ? ['Name', user.name] : null,
            user?.plans?.length ? ['Plan', user.plans.join(', ')] : null,
            ['Phone', user?.phone_verified ? `${ui_1.c.success(ui_1.sym.tick)} verified` : `${ui_1.c.warning(ui_1.sym.warn)} ${ui_1.c.warning('not verified')}`],
            expiresAt ? ['Session', `expires ${(0, ui_1.shortDate)(expiresAt)} ${ui_1.c.muted(`· ${(0, ui_1.relativeTime)(expiresAt)}`)}`] : null,
            ['Profile', `${ctx.profile} ${ui_1.c.muted(`· ${ctx.apiUrl}`)}`],
        ]), 
        /* Point at a key, because for day-to-day use it is the better credential —
           not merely the more convenient one. A session token expires in 7 days
           and CANNOT be revoked; a key lasts as long as you choose and can be
           killed from the account the moment you suspect it. */
        !quiet && '', !quiet && (0, ui_1.nextSteps)([
            ...(user?.phone_verified === false
                ? [(user.phone
                        ? ['hackerme phone send-code', 'verify it to see high & critical details']
                        : ['hackerme phone set --phone <number>', 'add one to see high & critical details'])]
                : []),
            ['hackerme apikey create --name laptop --use', 'a revocable key, no sign-in next week'],
        ]));
    });
}
/** Run a request under a spinner that is always cleared, so a failure or a prompt never lands mid-line. */
async function busy(message, work) {
    const s = (0, ui_1.spinner)(message);
    try {
        return await work();
    }
    finally {
        s.stop();
    }
}
/** A pre-rendered block of human chatter on stderr; silent under --json and --quiet. */
function stderrBlock(text) {
    const o = (0, output_1.outputOptions)();
    if (o.json || o.quiet || !text)
        return;
    process.stderr.write(`${text}\n`);
}
//# sourceMappingURL=login.js.map