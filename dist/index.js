#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const program_1 = require("./program");
const errors_1 = require("./core/errors");
const output_1 = require("./core/output");
/*
 * Entry point.
 *
 * Every command is allowed to simply throw. This is the one place that turns a
 * failure into the documented {ok:false,error:{...}} payload and the matching
 * exit code, so no command has to remember to do it and none of them can do it
 * inconsistently.
 */
/** Commander codes that mean "we printed what was asked for", not a failure. */
const HELP_CODES = new Set([
    'commander.help',
    'commander.helpDisplayed',
    'commander.version',
]);
async function main() {
    // Surfaced to the API in the User-Agent header.
    process.env.HACKERME_CLI_VERSION ??= require('../package.json').version;
    // Seeded from argv so a failure during bootstrap still honours --json; the
    // preAction hook replaces this with the parsed values before any command runs.
    (0, output_1.configureOutput)((0, output_1.initialOutputOptions)());
    const program = (0, program_1.buildProgram)();
    await program.parseAsync(process.argv);
}
/**
 * A commander failure as the JSON contract states it.
 *
 * `code` distinguishes the shapes a caller can actually recover from -
 * a missing option is fixable by adding it, an unknown command is not - so the
 * commander code is carried through rather than flattened to one USAGE_ERROR.
 */
function commanderError(err) {
    const code = String(err?.code ?? 'commander.error');
    const message = String(err?.message ?? 'Invalid command line')
        .replace(/^error:\s*/i, '')
        .split('\n')[0]
        .trim();
    const next = [];
    // Name the help page for the thing they were trying to run, where commander
    // told us what that was.
    const invocation = process.argv.slice(2).filter((a) => !a.startsWith('-'));
    next.push(invocation.length ? `hackerme ${invocation.join(' ')} --help` : 'hackerme --help');
    return (0, errors_1.localError)(code === 'commander.unknownCommand' ? 'UNKNOWN_COMMAND'
        : code === 'commander.unknownOption' ? 'UNKNOWN_OPTION'
            : code === 'commander.missingMandatoryOptionValue' || code === 'commander.missingArgument' ? 'MISSING_REQUIRED'
                : 'USAGE_ERROR', message, errors_1.ExitCode.Usage, next, { commander_code: code });
}
function report(err) {
    if (err instanceof errors_1.HackerMeError)
        process.exit((0, output_1.fail)(err));
    const anyErr = err;
    if (anyErr?.code?.startsWith?.('commander.')) {
        /* --help and --version printed what was ASKED for: a clean exit.
         *
         * Commander raises the same help codes for a group command invoked with no
         * subcommand (`hackerme scan`), where nothing was asked for and nothing was
         * done. That used to exit 0 with empty stdout - success plus no payload,
         * which is the worst pair a caller can be handed: an agent reads exit 0 and
         * concludes the scan list was empty. So the two cases are told apart by
         * whether help was actually requested, and the other one is a usage error. */
        if (HELP_CODES.has(anyErr.code)) {
            const argv = process.argv.slice(2);
            const askedForHelp = anyErr.code === 'commander.version'
                || argv.some((a) => a === '-h' || a === '--help' || a === 'help');
            if (askedForHelp)
                process.exit(0);
            const path = argv.filter((a) => !a.startsWith('-'));
            process.exit((0, output_1.fail)((0, errors_1.localError)('MISSING_SUBCOMMAND', path.length
                ? `\`hackerme ${path.join(' ')}\` is a group of commands and needs one of them.`
                : 'No command given.', errors_1.ExitCode.Usage, [`hackerme ${[...path, '--help'].join(' ')}`], { command: path.join(' ') || null })));
        }
        /* Everything else commander raises is the caller invoking us wrongly - an
           unknown flag, a missing required option, a bad argument. All of it is
           exit 2 (usage), never 1, so a script can tell "I called it wrong" from
           "it tried and failed".
         *
         * ROUTED THROUGH fail(), NOT exited straight from here. Commander has
         * already written its own message to stderr, which is all a person needs -
         * but under --json this used to exit 2 with ZERO BYTES on stdout, and an
         * agent doing JSON.parse(stdout) got an empty string and no `code` to
         * branch on. The documented contract is that stdout always carries
         * {ok:false,error} on failure, and a usage error is no exception. */
        process.exit((0, output_1.fail)(commanderError(anyErr)));
    }
    process.exit((0, output_1.fail)((0, errors_1.localError)('UNEXPECTED_ERROR', anyErr?.message ? String(anyErr.message) : String(err), errors_1.ExitCode.Unexpected, [], 
    // The stack is genuinely useful for a bug report but is noise in normal
    // use, so it rides along only under --verbose.
    process.argv.includes('--verbose') || process.argv.includes('-v')
        ? { stack: anyErr?.stack }
        : {})));
}
// A rejection that escapes the command tree would otherwise print a raw Node
// trace and exit 1, bypassing the JSON contract entirely.
process.on('unhandledRejection', report);
process.on('uncaughtException', report);
// EPIPE is normal when the consumer closes early (`hackerme scan list | head`).
// Without this, Node prints an unhandled error for a perfectly ordinary pipe.
process.stdout.on('error', (e) => {
    if (e?.code === 'EPIPE')
        process.exit(0);
    throw e;
});
main().catch(report);
//# sourceMappingURL=index.js.map