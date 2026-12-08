"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stepUpTokenFor = stepUpTokenFor;
exports.withStepUp = withStepUp;
const credentials_1 = require("./credentials");
const scopes_1 = require("./scopes");
const errors_1 = require("./errors");
const ui_1 = require("./ui");
const prompt_1 = require("./prompt");
/*
 * Satisfying a sensitive-scope challenge without leaving the command.
 *
 * A sensitive action answers 403 SENSITIVE_SCOPE_REQUIRED until the user
 * re-confirms by SMS. For an agent that is exactly right: it cannot be prompted,
 * so the failure must carry the commands that fix it.
 *
 * For a person at a terminal it is pure friction. They asked for a report, they
 * have their phone in their hand, and telling them to run two more commands and
 * then repeat the first is a worse experience for no security gain - the SMS is
 * sent and typed either way. So when there is someone to ask, we ask, and then
 * finish the job they actually asked for.
 *
 * The security properties are unchanged: the same SMS, the same scope, the same
 * short-lived token, the same server-side checks.
 */
/** The stored grant for a scope, if one is still valid. */
function stepUpTokenFor(ctx, scope) {
    return (0, credentials_1.getStepUpGrant)(ctx.profile, scope)?.token;
}
/** A mistyped digit should not cost the whole command; the server allows a few. */
const MAX_ATTEMPTS = 3;
/**
 * Run `attempt`, and if it is refused for want of a step-up, obtain one
 * interactively and run it again.
 *
 * `attempt` receives the token to send, so callers stay in charge of the actual
 * request. It is retried at most once: a second refusal means something other
 * than a missing grant, and looping would just resend SMS messages.
 *
 * The flow prompts part-way through, so a caller must not run a spinner across
 * the whole call - put it inside `attempt`, where withSpinner clears it before
 * the refusal reaches here.
 */
async function withStepUp(ctx, sessionToken, attempt, opts = {}) {
    const initialScope = opts.scope;
    try {
        return await attempt(initialScope ? stepUpTokenFor(ctx, initialScope) : undefined);
    }
    catch (e) {
        const err = e;
        if (err?.code !== 'SENSITIVE_SCOPE_REQUIRED')
            throw err;
        // The server names the scope it wants, which may be resource-bound
        // (view_report:42) and therefore not knowable before the call.
        const scope = String(err.details?.scope ?? initialScope ?? '');
        if (!scope)
            throw err;
        /* No human to ask: the structured error is the correct answer, and its
           `next` already names the two commands that resolve it.
    
           `isInteractive()` is the whole test, and --json deliberately does NOT
           suppress the prompt. Prompts are written to stderr and JSON to stdout, so
           they never collide: `scan get 1 --findings --json > out.json` asks on the
           terminal and writes clean JSON to the file. An agent cannot be prompted
           regardless, because its stdin is not a TTY. */
        if (!(0, prompt_1.isInteractive)())
            throw err;
        const token = await obtainStepUp(ctx, sessionToken, scope);
        return attempt(token);
    }
}
/** Send the SMS, take the code, store the grant, return its token. */
async function obtainStepUp(ctx, sessionToken, rawScope) {
    const parsed = (0, scopes_1.parseScope)(rawScope);
    const phone = phoneHint(ctx);
    /* Say what is being approved BEFORE anything is sent. The SMS names the same
       action, so the user can match the two - and refuse a code for something
       they did not ask for. */
    say();
    say(`${ui_1.c.accent(ui_1.sym.shield)} ${ui_1.c.bold('Confirm it’s you')}  ${ui_1.c.faint(parsed.scope)}`);
    say(`  To ${ui_1.c.bold((0, scopes_1.scopeAction)(parsed.base))}, confirm with the code we text you.`);
    say(ui_1.c.muted('  The text names this action. If it names something else, stop here.'));
    // A failure HERE is not something a prompt can fix - no phone on the account,
    // an OTP cooldown - so it propagates with the server's own code and hints.
    const requested = await busy(`Texting a code to ${phone}…`, () => ctx.client.request({
        method: 'POST',
        path: '/api/auth/sensitive/request',
        body: { scope: parsed.scope },
        token: sessionToken,
    }), () => `Code sent to ${phone}`);
    for (let attempt = 1;; attempt++) {
        const code = (await (0, prompt_1.promptText)('SMS code')).trim();
        if (!code) {
            throw (0, errors_1.localError)('SENSITIVE_SCOPE_REQUIRED', 'No code entered.', errors_1.ExitCode.StepUpRequired, [`hackerme stepup verify --scope ${parsed.scope} --code <6-digit-code>`], { scope: parsed.scope });
        }
        try {
            const verified = await busy('Checking code…', () => ctx.client.request({
                method: 'POST',
                path: '/api/auth/sensitive/verify',
                body: { scope: parsed.scope, code },
                token: sessionToken,
            }), (v) => `Confirmed ${ui_1.c.muted(`· valid for ${v.expires_in_minutes ?? requested.expires_in_minutes ?? 7} minutes`)}`);
            // Deadline from the API's stated lifetime rather than the token's own
            // contents: the server owns this policy and may change it.
            const expiresAt = Date.now() + (verified.expires_in_minutes ?? requested.expires_in_minutes ?? 7) * 60_000;
            (0, credentials_1.saveStepUpGrant)(ctx.profile, { token: verified.step_up_token, scope: parsed.scope, expiresAt });
            say();
            return verified.step_up_token;
        }
        catch (e) {
            const badCode = e?.status === 400;
            if (!badCode || attempt >= MAX_ATTEMPTS) {
                if (badCode) {
                    throw (0, errors_1.localError)('SENSITIVE_SCOPE_REQUIRED', `${e.message} Confirmation not completed.`, errors_1.ExitCode.StepUpRequired, [`hackerme stepup request --scope ${parsed.scope}`], { scope: parsed.scope, attempts: attempt });
                }
                throw e;
            }
            const left = MAX_ATTEMPTS - attempt;
            say(`${ui_1.c.warning(ui_1.sym.warn)} ${e.message} ${ui_1.c.muted(`· ${left} ${left === 1 ? 'try' : 'tries'} left`)}`);
        }
    }
}
/* ── presentation ─────────────────────────────────────────────────────────── */
/*
 * Everything this flow writes goes straight to stderr rather than through the
 * chatter helpers, which fall silent under --json and --quiet. The prompt still
 * appears in both, and a code prompt with no word about what it approves is
 * exactly the moment a user should not be left guessing.
 */
function say(line = '') {
    process.stderr.write(`${line}\n`);
}
/** A spinner while `work` runs, then a settled line - printed even where spinners are silenced. */
async function busy(message, work, done) {
    const s = (0, ui_1.spinner)(message);
    let result;
    try {
        result = await work();
    }
    finally {
        s.stop();
    }
    say(`${ui_1.c.success(ui_1.sym.tick)} ${done(result)}`);
    return result;
}
/**
 * `the phone ending in 67`: enough for the user to recognise their own number,
 * too little to be worth reading over a shoulder. From the stored sign-in
 * profile, so it names nothing the server has not already told this machine.
 */
function phoneHint(ctx) {
    const digits = String((0, credentials_1.getProfileCredentials)(ctx.profile).session?.user?.phone ?? '').replace(/\D/g, '');
    return digits.length >= 6 ? `the phone ending in ${digits.slice(-2)}` : 'the phone on this account';
}
//# sourceMappingURL=step-up.js.map