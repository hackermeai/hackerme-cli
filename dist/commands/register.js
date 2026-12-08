"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerRegister = registerRegister;
const context_1 = require("../core/context");
const errors_1 = require("../core/errors");
const output_1 = require("../core/output");
const prompt_1 = require("../core/prompt");
const ui_1 = require("../core/ui");
function registerRegister(program) {
    program
        .command('register')
        .description('Create a new HackerMe account')
        .option('--email <email>', 'account email')
        .option('--name <name>', 'your full name')
        .option('--company <company>', 'company name')
        .option('--who-are-you <role>', 'how you describe yourself (used for onboarding)')
        .option('--password-stdin', 'read the password from stdin instead of prompting')
        .addHelpText('after', [
        '',
        'Why there is no --password flag:',
        '  Arguments are visible to other processes and are recorded in shell and',
        '  AI-agent transcripts. The password is prompted for, or read from stdin.',
    ].join('\n'))
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        await runRegister(ctx, flags);
    });
    const auth = program.command('auth').description('Email verification helpers');
    auth
        .command('resend-verification')
        .description('Re-send the account verification email')
        .requiredOption('--email <email>', 'account email')
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const sending = (0, ui_1.spinner)(`Sending a verification link to ${flags.email}`);
        let res;
        try {
            res = await ctx.client.request({
                method: 'POST',
                path: '/api/auth/resend-verification',
                body: { email: flags.email },
            });
        }
        finally {
            sending.stop();
        }
        (0, output_1.ok)({ email: flags.email, message: res?.message ?? null }, () => {
            (0, ui_1.success)(res?.message ?? `Verification email re-sent to ${flags.email}`);
            stderrBlock(`\n${(0, ui_1.nextSteps)([[`hackerme login --email ${flags.email}`, 'once you have clicked the link']])}`);
        });
    });
}
async function runRegister(ctx, flags) {
    // Open with a heading only when there is a conversation to frame; at a
    // terminal there always is, because the password is always prompted for.
    if ((0, prompt_1.isInteractive)()) {
        stderrBlock(`\n${(0, ui_1.title)('Create your HackerMe account', { subtitle: `profile ${ctx.profile} · ${ctx.apiUrl}` })}\n`);
    }
    const email = flags.email || ((0, prompt_1.isInteractive)() ? await (0, prompt_1.promptText)('Email') : '');
    if (!email) {
        throw (0, errors_1.localError)('EMAIL_REQUIRED', 'An email address is required.', errors_1.ExitCode.Usage, [
            'hackerme register --email <email> --name <name>',
        ]);
    }
    const name = flags.name || ((0, prompt_1.isInteractive)() ? await (0, prompt_1.promptText)('Full name') : '');
    if (!name) {
        throw (0, errors_1.localError)('NAME_REQUIRED', 'A full name is required.', errors_1.ExitCode.Usage, [
            `hackerme register --email ${email} --name <name>`,
        ]);
    }
    const company = flags.company ?? ((0, prompt_1.isInteractive)() ? await (0, prompt_1.promptText)('Company (optional)') : '') ?? '';
    const password = await (0, prompt_1.resolveSecret)(!!flags.passwordStdin, 'Password', [
        `printf %s "$PASSWORD" | hackerme register --email ${email} --name ${JSON.stringify(name)} --password-stdin`,
    ]);
    // The API returns `unmet` (the failed password-rule ids) on a 400; errors.ts
    // passes it through in `details` and output.ts prints it, so a rejected
    // password says which rule it missed rather than just "registration failed".
    const creating = (0, ui_1.spinner)('Creating your account');
    let res;
    try {
        res = await ctx.client.request({
            method: 'POST',
            path: '/api/auth/register',
            body: {
                email,
                password,
                name,
                ...(company ? { company } : {}),
                ...(flags.whoAreYou ? { who_are_you: flags.whoAreYou } : {}),
            },
        });
    }
    finally {
        creating.stop();
    }
    (0, output_1.ok)({
        email: res.email ?? email,
        email_verification_required: res.emailVerificationRequired ?? true,
        message: res.message ?? null,
        next: [`hackerme auth resend-verification --email ${email}`, 'hackerme login'],
    }, () => {
        (0, ui_1.print)(
        // Set the result apart from the prompts above it.
        (0, prompt_1.isInteractive)() && '', (0, ui_1.title)(`Account created for ${email}`, { icon: ui_1.c.success(ui_1.sym.tick) }), '', (0, ui_1.kv)([
            ['Name', name],
            company ? ['Company', company] : null,
        ]), '', (0, ui_1.box)([
            ui_1.c.bold('Check your inbox'),
            `We sent a verification link to ${ui_1.c.brand(email)}.`,
            'Click it before signing in.',
        ], { tone: 'brand' }), '', (0, ui_1.nextSteps)([
            [`hackerme login --email ${email}`, 'after verifying'],
            [`hackerme auth resend-verification --email ${email}`, 'no email?'],
        ]));
    });
}
/** A pre-rendered block of human chatter on stderr; silent under --json and --quiet. */
function stderrBlock(text) {
    const o = (0, output_1.outputOptions)();
    if (o.json || o.quiet || !text)
        return;
    process.stderr.write(`${text}\n`);
}
//# sourceMappingURL=register.js.map