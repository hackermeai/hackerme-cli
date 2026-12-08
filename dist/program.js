"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildProgram = buildProgram;
const commander_1 = require("commander");
const errors_1 = require("./core/errors");
const output_1 = require("./core/output");
const context_1 = require("./core/context");
const ui_1 = require("./core/ui");
const init_1 = require("./commands/init");
const register_1 = require("./commands/register");
const login_1 = require("./commands/login");
const logout_1 = require("./commands/logout");
const whoami_1 = require("./commands/whoami");
const status_1 = require("./commands/status");
const phone_1 = require("./commands/phone");
const stepup_1 = require("./commands/stepup");
const apikey_1 = require("./commands/apikey");
const open_1 = require("./commands/open");
const protection_1 = require("./commands/protection");
const schedules_1 = require("./commands/schedules");
const scan_1 = require("./commands/scan");
const tokens_1 = require("./commands/tokens");
const domain_1 = require("./commands/domain");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { version } = require('../package.json');
function buildProgram() {
    const program = new commander_1.Command();
    program
        .name('hackerme')
        .description('Security scanning from the command line.')
        .version(version, '-V, --version', 'print the CLI version')
        .helpCommand('help [command]', 'Show help for a command')
        .showHelpAfterError(HELP_AFTER_ERROR)
        // Hand every commander outcome to the top-level handler, which is the single
        // place that maps them onto the documented exit codes. Commander's own
        // defaults exit 1 for a missing required option, which would be
        // indistinguishable from "the thing you asked for failed".
        .exitOverride()
        // Both are inherited by every subcommand registered below, so they must be
        // configured before any register* call.
        .configureHelp({ formatHelp })
        .configureOutput(helpOutput);
    /* ── global flags ─────────────────────────────────────────────────────────
     * Declared once on the root and read by every command through
     * `cmd.optsWithGlobals()`, so a flag can be written before or after the
     * subcommand name and behave identically. */
    program
        .option('--json', 'emit machine-readable JSON on stdout (default when stdout is not a terminal)')
        .option('--human', 'force human-readable output even when stdout is not a terminal')
        .option('--profile <name>', 'configuration profile to use', process.env.HACKERME_PROFILE)
        .option('--api-url <url>', 'override the API base URL for this invocation')
        .option('--web-url <url>', 'override the web app URL used for browser links')
        .option('--timezone <tz>', 'IANA timezone sent as X-Timezone (affects schedule times)')
        .option('--timeout <ms>', 'request timeout in milliseconds', '30000')
        .option('--no-color', 'disable coloured output')
        .option('-v, --verbose', 'log requests to stderr (secrets redacted)')
        .option('-q, --quiet', 'suppress informational output');
    /* Establish output mode before ANY action runs.
     *
     * It cannot be left to buildContext: `init` deliberately never calls it (it
     * has to work before a profile exists), and buildContext can itself throw
     * NOT_INITIALIZED before reaching its own configureOutput call. Both cases
     * used to print human text under --json. A preAction hook fires after global
     * flags are parsed and before the action, which is exactly the right moment. */
    program.hook('preAction', (_thisCommand, actionCommand) => {
        (0, output_1.configureOutput)((0, context_1.resolveOutputOptions)(actionCommand.optsWithGlobals()));
    });
    (0, init_1.registerInit)(program);
    (0, register_1.registerRegister)(program);
    (0, login_1.registerLogin)(program);
    (0, logout_1.registerLogout)(program);
    (0, whoami_1.registerWhoami)(program);
    (0, status_1.registerStatus)(program);
    (0, phone_1.registerPhone)(program);
    (0, stepup_1.registerStepUp)(program);
    (0, apikey_1.registerApiKey)(program);
    (0, scan_1.registerScan)(program);
    (0, tokens_1.registerTokens)(program);
    (0, domain_1.registerDomain)(program);
    (0, open_1.registerOpen)(program);
    (0, protection_1.registerProtection)(program);
    (0, schedules_1.registerSchedules)(program);
    // Error hints are written against the finished command set; this filters them
    // to what actually exists today, so a hint can never name a command that would
    // fail with a usage error. See the note in core/errors.ts.
    (0, errors_1.registerCommandNames)(collectCommandPaths(program));
    // Every subcommand's help ends by pointing back at the flags it inherits,
    // which commander would otherwise never mention below the root.
    program.addHelpText('afterAll', ({ command }) => command.parent
        ? `\n${ui_1.c.muted(`Global options, on every command: ${GLOBAL_OPTION_NAMES}`)}`
        : '');
    return program;
}
/** Every command path, including subcommands ("auth resend-verification"). */
function collectCommandPaths(root, prefix = '') {
    const names = [];
    for (const cmd of root.commands) {
        const name = prefix ? `${prefix} ${cmd.name()}` : cmd.name();
        names.push(name);
        names.push(...collectCommandPaths(cmd, name));
    }
    return names;
}
/* ── help ───────────────────────────────────────────────────────────────────
 * Commander's layout is replaced wholesale rather than patched term by term:
 * grouping the root command list and aligning every block to one column is not
 * something the per-item hooks can express. The underlying data (visible
 * commands, options, arguments, descriptions) still comes from the Help helper,
 * so hidden options and the implicit help command behave exactly as before. */
/** Top-level command groups, in the order a new user meets them. */
const COMMAND_GROUPS = [
    ['Setup', ['init', 'register', 'login', 'logout']],
    ['Scanning', ['scan']],
    ['Targets & monitoring', ['domain', 'protection', 'schedules']],
    ['Account & security', ['whoami', 'status', 'tokens', 'apikey', 'phone', 'stepup', 'auth']],
];
/** Anything not placed above (including a command added later) lands here. */
const OTHER_GROUP = 'More';
/**
 * Subcommand order within a group: the order you use them, not the order they
 * were registered or the alphabet. `domain add` before `domain verify` before
 * `domain remove` reads as the job it is part of.
 *
 * Names missing from a list keep their registration order, after the listed
 * ones, so a command added later is never dropped from the help.
 */
const SUBCOMMAND_ORDER = {
    'hackerme scan': ['create', 'list', 'get', 'watch', 'cancel', 'types'],
    'hackerme domain': ['add', 'verify', 'list', 'subdomains', 'remove', 'web'],
    'hackerme protection': ['free', 'upgrade', 'list', 'show', 'findings', 'targets', 'cancel'],
    'hackerme protection targets': ['add', 'remove'],
    'hackerme apikey': ['create', 'list', 'use', 'forget', 'revoke'],
    'hackerme phone': ['set', 'send-code', 'verify'],
    'hackerme stepup': ['request', 'verify'],
    'hackerme auth': ['resend-verification'],
};
/** Named on each subcommand's help, since the root page no longer lists them. */
const GLOBAL_OPTION_NAMES = '--json  --human  --profile  --api-url  --web-url  --timezone  --timeout  --no-color  -v  -q';
/* ── examples ───────────────────────────────────────────────────────────────
 * Every command carries worked examples, kept in one place so they can be read
 * as a set: the same task never appears under two different spellings, and a
 * flag renamed in one entry is obvious against its neighbours.
 *
 * Each entry is [what it does, the command]. The comment is what the reader
 * scans; the command is what they copy, so it is always complete and runnable
 * as written - no placeholders beyond an obvious <id> or example.com. */
const EXAMPLES = {
    'hackerme init': [
        ['Choose an environment interactively', 'hackerme init'],
        ['Connect to dev under its own profile', 'hackerme init --env dev --profile dev --set-default'],
        ['Point at a local API', 'hackerme init --api-url http://localhost:3000 --profile local --yes'],
        ['Set up with an API key you already hold', 'printf %s "$HACKERME_KEY" | hackerme init --api-key-stdin --env production --yes'],
    ],
    'hackerme register': [
        ['Create an account, answering the prompts', 'hackerme register'],
        ['Create one non-interactively', 'printf %s "$PASSWORD" | hackerme register --email you@example.com --name "Your Name" --password-stdin'],
    ],
    'hackerme auth': [
        ['Send the verification email again', 'hackerme auth resend-verification --email you@example.com'],
    ],
    'hackerme auth resend-verification': [
        ['Send the verification email again', 'hackerme auth resend-verification --email you@example.com'],
    ],
    'hackerme login': [
        ['Sign in, with a hidden password prompt', 'hackerme login --email you@example.com'],
        ['Sign in from a script', 'printf %s "$PASSWORD" | hackerme login --email you@example.com --password-stdin'],
        ['Finish a two-factor sign-in', 'hackerme login --otp 123456'],
        ['Send a new two-factor code', 'hackerme login --resend-otp'],
    ],
    'hackerme logout': [
        ['Sign out of this profile', 'hackerme logout'],
        ['Sign out of every profile on this machine', 'hackerme logout --all'],
    ],
    'hackerme whoami': [
        ['Show the signed-in account', 'hackerme whoami'],
        ['Check whether the phone is verified', 'hackerme whoami --json | jq .data.user.phone_verified'],
    ],
    'hackerme status': [
        ['Show configuration and sign-in state', 'hackerme status'],
        ['Also confirm the API is reachable', 'hackerme status --check'],
        ['Check a different profile', 'hackerme --profile ci status'],
    ],
    'hackerme scan': [
        ['Start a scan and follow it', 'hackerme scan create --target example.com --watch'],
        ['See what the tiers cost', 'hackerme scan types'],
        ['Read a finished report', 'hackerme scan get 1042 --findings'],
    ],
    'hackerme scan create': [
        ['Start a standard scan (tier is asked for)', 'hackerme scan create --target example.com'],
        ['Run a deep scan and wait for it', 'hackerme scan create --target example.com --type deep --watch'],
        ['Record who authorized the test', 'hackerme scan create --target example.com --authorized-by "Jane Doe"'],
    ],
    'hackerme scan list': [
        ['Your ten most recent finished scans', 'hackerme scan list --status complete --limit 10'],
        ['Everything run against one host', 'hackerme scan list --domain example.com'],
        ['Deep scans from this month', 'hackerme scan list --type deep --from 2026-09-01'],
    ],
    'hackerme scan get': [
        ['Summary of one scan', 'hackerme scan get 1042'],
        ['List every finding', 'hackerme scan get 1042 --findings'],
        ['Save the full report (file mode 0600)', 'hackerme scan get 1042 --output report.json'],
        ['Pull out finding titles', "hackerme scan get 1042 --findings --json | jq '.data.findings[].title'"],
    ],
    'hackerme scan watch': [
        ['Wait for a scan, live', 'hackerme scan watch 1042'],
        ['Check less often, give up after 10 minutes', 'hackerme scan watch 1042 --interval 30 --max-wait 600'],
    ],
    'hackerme scan cancel': [
        ['Stop a queued or running scan', 'hackerme scan cancel 1042'],
    ],
    'hackerme scan types': [
        ['Tiers, with live token costs', 'hackerme scan types'],
    ],
    'hackerme tokens': [
        ['Balance, locked tokens and plan allowance', 'hackerme tokens'],
        ['Just the spendable balance', 'hackerme tokens --json | jq .data.tokens'],
    ],
    'hackerme domain': [
        ['Add a domain and get its DNS record', 'hackerme domain add example.com'],
        ['Check whether the record is visible yet', 'hackerme domain verify 12'],
    ],
    'hackerme domain add': [
        ['Add a domain you own', 'hackerme domain add example.com'],
        ['Verifying the apex covers every subdomain', 'hackerme domain add example.com'],
    ],
    'hackerme domain list': [
        ['Your domains and their state', 'hackerme domain list'],
    ],
    'hackerme domain verify': [
        ['Check the DNS record now', 'hackerme domain verify 12'],
        ['Retry every minute until it passes', 'until hackerme domain verify 12; do sleep 60; done'],
    ],
    'hackerme domain remove': [
        ['Remove a domain, with a confirmation', 'hackerme domain remove 12'],
        ['Remove it without being asked', 'hackerme domain remove 12 --yes'],
    ],
    'hackerme domain subdomains': [
        ['Subdomains found for a domain', 'hackerme domain subdomains 12'],
        ['Look for new ones now', 'hackerme domain subdomains 12 --refresh'],
    ],
    'hackerme domain web': [
        ['Link to the domains page', 'hackerme domain web'],
    ],
    'hackerme protection': [
        ['Start free weekly monitoring', 'hackerme protection free --domain example.com'],
        ['See what is being watched', 'hackerme protection list'],
        ['Open one plan by its domain', 'hackerme protection show example.com'],
    ],
    'hackerme protection free': [
        ['Watch a domain weekly, at no cost', 'hackerme protection free --domain example.com'],
    ],
    'hackerme protection list': [
        ['Every plan, paid and free', 'hackerme protection list'],
    ],
    'hackerme protection show': [
        ['A plan and the sites it watches', 'hackerme protection show example.com'],
        ['The same plan, by its id', 'hackerme protection show 10'],
    ],
    'hackerme protection findings': [
        ['What monitoring found, per site', 'hackerme protection findings example.com'],
        ['Findings for one watched site', 'hackerme protection findings example.com --target-id 101'],
    ],
    'hackerme protection cancel': [
        ['Stop free monitoring for a domain', 'hackerme protection cancel --plan-id example.com'],
        ['Stop it without the confirmation', 'hackerme protection cancel --plan-id example.com --yes'],
    ],
    'hackerme protection upgrade': [
        ['Get an upgrade link (you pay in the browser)', 'hackerme protection upgrade --domain example.com'],
        ['Open that page directly', 'hackerme protection upgrade --domain example.com --launch'],
    ],
    'hackerme protection targets': [
        ['Link to add a watched site', 'hackerme protection targets add --plan-id 10'],
        ['Link to remove one', 'hackerme protection targets remove --plan-id 10 --target-id 101'],
    ],
    'hackerme protection targets add': [
        ['Link to add a watched site (the price changes)', 'hackerme protection targets add --plan-id 10'],
    ],
    'hackerme protection targets remove': [
        ['Link to remove a watched site', 'hackerme protection targets remove --plan-id 10 --target-id 101'],
    ],
    'hackerme schedules': [
        ['Link to scheduled scans', 'hackerme schedules'],
        ['Open them in your browser', 'hackerme schedules --launch'],
    ],
    'hackerme apikey': [
        ['Create a key and use it here', 'hackerme apikey create --name laptop --expires 2027-01-31 --use'],
        ['Kill a key that leaked', 'hackerme apikey revoke 12 --yes'],
    ],
    'hackerme apikey list': [
        ['Your keys, newest first', 'hackerme apikey list'],
    ],
    'hackerme apikey create': [
        ['Create a key and authenticate with it', 'hackerme apikey create --name laptop --expires 2027-01-31 --use'],
        ['Write it straight to a file (mode 0600)', 'hackerme apikey create --name ci --output ~/.hackerme/ci.key'],
    ],
    'hackerme apikey revoke': [
        ['Revoke a key, with a confirmation', 'hackerme apikey revoke 12'],
        ['Revoke it from a script', 'hackerme apikey revoke 12 --yes'],
    ],
    'hackerme apikey use': [
        ['Use a key on this profile', 'printf %s "$HACKERME_KEY" | hackerme apikey use'],
    ],
    'hackerme apikey forget': [
        ['Drop the stored key and sign in again', 'hackerme apikey forget'],
    ],
    'hackerme phone': [
        ['Add a number and verify it in one step', 'hackerme phone set --phone +972501234567'],
        ['Enter the code when nobody can be prompted', 'hackerme phone verify --code 123456'],
    ],
    'hackerme phone set': [
        ['Set a number; the code is asked for inline', 'hackerme phone set --phone +972501234567'],
    ],
    'hackerme phone send-code': [
        ['Send the code again', 'hackerme phone send-code'],
    ],
    'hackerme phone verify': [
        ['Finish verification with the code', 'hackerme phone verify --code 123456'],
    ],
    'hackerme stepup': [
        ['Approve a sensitive action from a script', 'hackerme stepup request --scope generate_api_key'],
        ['Then confirm with the code', 'hackerme stepup verify --scope generate_api_key --code 123456'],
    ],
    'hackerme stepup request': [
        ['Text a code for a new API key', 'hackerme stepup request --scope generate_api_key'],
        ['Text a code to open one report', 'hackerme stepup request --scope view_report:1042'],
    ],
    'hackerme stepup verify': [
        ['Confirm the code and store the grant', 'hackerme stepup verify --scope generate_api_key --code 123456'],
    ],
    'hackerme open': [
        ['List every page', 'hackerme open'],
        ['Print a link to buy tokens', 'hackerme open buy-tokens'],
        ['Open monitoring for one domain', 'hackerme open protection --domain example.com --launch'],
    ],
};
const INDENT = '  ';
const GAP = '   ';
/** `Commands:` - a section label, in the shape docker and kubectl use. */
function heading(label) {
    return ui_1.c.bold(`${label}:`);
}
/**
 * The examples block:
 *
 *   Examples:
 *     # Run a deep scan and wait for it
 *     hackerme scan create --target example.com --type deep --watch
 *
 * The comment above each line rather than beside it, so a long command never
 * wraps away from its explanation and the whole line stays copy-pasteable.
 */
function exampleLines(examples) {
    const out = [];
    examples.forEach(([why, command], i) => {
        if (i)
            out.push('');
        out.push(`${INDENT}${ui_1.c.muted(`# ${why}`)}`, `${INDENT}${ui_1.c.brand(command)}`);
    });
    return out;
}
/** Greedy word wrap on printed width. A word longer than the line gets a line to itself. */
function wrapWords(text, max) {
    const lines = [];
    for (const paragraph of text.split('\n')) {
        let line = '';
        for (const word of paragraph.split(/\s+/).filter(Boolean)) {
            if (line && (0, ui_1.width)(line) + 1 + (0, ui_1.width)(word) > max) {
                lines.push(line);
                line = word;
            }
            else {
                line = line ? `${line} ${word}` : word;
            }
        }
        lines.push(line);
    }
    return lines;
}
/** A two-column block: styled term, muted description wrapped under itself. */
function termList(rows, termWidth, helpWidth) {
    const descWidth = Math.max(24, helpWidth - INDENT.length - termWidth - GAP.length);
    const hang = ' '.repeat(INDENT.length + termWidth + GAP.length);
    const out = [];
    for (const [term, description] of rows) {
        const wrapped = description ? wrapWords(description, descWidth) : [''];
        // A term wider than the column (rare) pushes its description to the next line.
        if ((0, ui_1.width)(term) > termWidth) {
            out.push(`${INDENT}${term}`);
            wrapped.forEach((l) => out.push(`${hang}${ui_1.c.muted(l)}`));
            continue;
        }
        wrapped.forEach((l, i) => {
            const lead = i === 0 ? `${INDENT}${(0, ui_1.padEnd)(term, termWidth)}${GAP}` : hang;
            out.push(`${lead}${ui_1.c.muted(l)}`.replace(/\s+$/, ''));
        });
    }
    return out;
}
/** `hackerme scan get` */
function commandPath(cmd) {
    const parts = [];
    for (let at = cmd; at; at = at.parent)
        parts.unshift(at.name());
    return parts.join(' ');
}
/** `open [page]`: the name in brand, its arguments muted. `[options]` is left to the command's own help. */
function subcommandTerm(sub) {
    const aliases = sub.aliases().length ? `|${sub.aliases().join('|')}` : '';
    const args = sub
        .registeredArguments ?? [];
    const argText = args.map(bracketed).join(' ');
    return `${ui_1.c.brand(sub.name() + aliases)}${argText ? ` ${ui_1.c.muted(argText)}` : ''}`;
}
/** `-v, --verbose` / `    --json`: long flags line up whether or not a short form exists. */
function optionTerm(option, helper, padShort) {
    const flags = helper.optionTerm(option);
    const painted = flags.replace(/([<[][^>\]]+[>\]])/g, (m) => ui_1.c.muted(m));
    return padShort && !option.short ? `    ${painted}` : painted;
}
/** `<id>` for a required argument, `[page]` for an optional one. */
function bracketed(arg) {
    const inner = `${arg.name()}${arg.variadic ? '...' : ''}`;
    return arg.required ? `<${inner}>` : `[${inner}]`;
}
function usageLine(cmd, helper) {
    const hasSubcommands = helper.visibleCommands(cmd).length > 0;
    const args = helper.visibleArguments(cmd).map(bracketed);
    const hasFlags = helper.visibleOptions(cmd).some((o) => o.long !== '--help');
    const tail = [
        hasSubcommands ? '<command>' : '',
        ...args,
        hasFlags || !cmd.parent ? '[options]' : '',
    ].filter(Boolean).join(' ');
    return `${INDENT}${ui_1.c.brand(commandPath(cmd))}${tail ? ` ${ui_1.c.muted(tail)}` : ''}`;
}
/** Help output this module rendered itself, so writeOut can tell it from addHelpText strings. */
const rendered = new Set();
function formatHelp(cmd, helper) {
    const helpWidth = Math.max(60, Math.min(helper.helpWidth || 80, 100));
    const isRoot = !cmd.parent;
    const subcommands = helper.visibleCommands(cmd);
    const args = helper.visibleArguments(cmd);
    let options = helper.visibleOptions(cmd);
    // On a command that only groups subcommands, "-h, --help" alone is noise.
    if (subcommands.length && options.every((o) => o.long === '--help'))
        options = [];
    const padShort = options.some((o) => !!o.short);
    const order = SUBCOMMAND_ORDER[commandPath(cmd)] ?? [];
    const rank = (sub) => {
        const at = order.indexOf(sub.name());
        // Unlisted commands keep their registration order, after the listed ones;
        // `help` is always last, wherever it was added.
        return sub.name() === 'help' ? Number.MAX_SAFE_INTEGER : at === -1 ? order.length : at;
    };
    const ordered = subcommands
        .map((sub, i) => ({ sub, i }))
        .sort((a, b) => rank(a.sub) - rank(b.sub) || a.i - b.i)
        .map(({ sub }) => sub);
    const commandRows = ordered.map((sub) => [sub, [subcommandTerm(sub), helper.subcommandDescription(sub)]]);
    const argumentRows = args.map((a) => [ui_1.c.muted(helper.argumentTerm(a)), helper.argumentDescription(a)]);
    const optionRows = options.map((o) => [optionTerm(o, helper, padShort), helper.optionDescription(o)]);
    // One term column for the whole page, so every block lines up.
    const termWidth = Math.min(30, Math.max(0, ...[...commandRows.map(([, r]) => r), ...argumentRows, ...optionRows].map(([t]) => (0, ui_1.width)(t))));
    const out = [];
    const description = helper.commandDescription(cmd);
    if (isRoot) {
        out.push(`${ui_1.c.accent(ui_1.sym.shield)} ${ui_1.c.bold('HackerMe')} ${ui_1.c.muted(`v${version}`)}`);
    }
    else {
        out.push(`${ui_1.c.accent(ui_1.sym.shield)} ${ui_1.c.bold(commandPath(cmd))}`);
    }
    if (description)
        out.push(...wrapWords(description, helpWidth - INDENT.length).map((l) => `${INDENT}${ui_1.c.muted(l)}`));
    out.push('', heading('Usage'), usageLine(cmd, helper));
    /* The pointer to per-command help sits directly under the usage line, where a
       reader who has not found what they want yet is still looking - rather than
       at the foot of a long page they may never reach. */
    if (commandRows.length) {
        const path = isRoot ? 'hackerme' : commandPath(cmd);
        out.push('', `${INDENT}${ui_1.c.muted(`Run ${ui_1.c.brand(`${path} <command> --help`)} for more information on a command.`)}`);
    }
    if (argumentRows.length)
        out.push('', heading('Arguments'), ...termList(argumentRows, termWidth, helpWidth));
    if (commandRows.length) {
        if (isRoot) {
            const byName = new Map(commandRows.map(([sub, row]) => [sub.name(), row]));
            const placed = new Set();
            for (const [label, names] of COMMAND_GROUPS) {
                const rows = names.filter((n) => byName.has(n)).map((n) => (placed.add(n), byName.get(n)));
                if (rows.length)
                    out.push('', heading(label), ...termList(rows, termWidth, helpWidth));
            }
            const rest = commandRows.filter(([sub]) => !placed.has(sub.name())).map(([, row]) => row);
            if (rest.length)
                out.push('', heading(OTHER_GROUP), ...termList(rest, termWidth, helpWidth));
        }
        else {
            out.push('', heading('Commands'), ...termList(commandRows.map(([, row]) => row), termWidth, helpWidth));
        }
    }
    if (optionRows.length && !isRoot)
        out.push('', heading('Options'), ...termList(optionRows, termWidth, helpWidth));
    const examples = EXAMPLES[commandPath(cmd)];
    if (examples?.length && !isRoot)
        out.push('', heading('Examples'), ...exampleLines(examples));
    const text = `${out.join('\n')}\n`;
    rendered.add(text);
    return text;
}
/* ── help text added by commands ────────────────────────────────────────────
 * Commands append examples and notes with addHelpText as plain strings. Rather
 * than making every command file hand-style them, the recurring shapes are
 * styled here as they are written: a short "Heading:" (or ALL-CAPS heading)
 * after a blank line becomes a bold section label, and an indented line that is
 * a hackerme invocation is painted as a command to copy. Anything else passes
 * through untouched, so an unusual note can never be mangled. */
function styleAddedHelp(text) {
    const lines = text.split('\n');
    let continuation = false;
    return lines
        .map((line, i) => {
        const prevBlank = i === 0 || lines[i - 1].trim() === '';
        const nextIndented = /^\s+\S/.test(lines[i + 1] ?? '');
        if (prevBlank && nextIndented && /^[A-Z][^.!?]{0,38}:$/.test(line)) {
            continuation = false;
            return heading(line.slice(0, -1)); // heading() re-adds the colon
        }
        if (prevBlank && /^[A-Z][A-Z &/-]{2,38}$/.test(line)) {
            continuation = false;
            return heading(line.charAt(0) + line.slice(1).toLowerCase());
        }
        const indent = line.match(/^\s+/)?.[0] ?? '';
        const body = line.slice(indent.length);
        if (indent && (continuation || /^hackerme\s/.test(body) || /\|\s*hackerme\s/.test(body))) {
            continuation = /\\$/.test(body);
            return `${indent}${ui_1.c.brand(body)}`;
        }
        continuation = false;
        return line;
    })
        .join('\n');
}
/** Whether stdout itself may carry colour: `hackerme --help | less` must get plain text. */
function stdoutColor() {
    const force = process.env.FORCE_COLOR;
    return !!process.stdout.isTTY || (force !== undefined && force !== '' && force !== '0' && force !== 'false');
}
const HELP_AFTER_ERROR = '(run with --help for usage)';
/** Whether this invocation asked for help, rather than being shown it. */
function helpWasRequested() {
    return process.argv.slice(2).some((a) => a === '-h' || a === '--help' || a === 'help');
}
const helpOutput = {
    writeOut(str) {
        const styled = rendered.has(str) ? str : styleAddedHelp(str);
        /* Help the caller ASKED for is the output of the command, and goes to
           stdout even under --json - `hackerme --help | less` is the ordinary way to
           read it, and piping is itself what turns --json on.
         *
           Help printed BESIDE an error (a group command with no subcommand) is not
           the output; the error payload is. That help goes to stderr, or stdout
           would carry a page of text followed by JSON and parse as neither. */
        if ((0, output_1.outputOptions)().json && !helpWasRequested()) {
            process.stderr.write(process.stderr.isTTY ? styled : (0, ui_1.stripAnsi)(styled));
            return;
        }
        process.stdout.write(stdoutColor() ? styled : (0, ui_1.stripAnsi)(styled));
    },
    writeErr(str) {
        if (str === `${HELP_AFTER_ERROR}\n`) {
            process.stderr.write((0, output_1.outputOptions)().json ? str : `${INDENT}${ui_1.c.muted('Run with --help for usage.')}\n\n`);
            return;
        }
        process.stderr.write(rendered.has(str) ? str : styleAddedHelp(str));
    },
    /** `error: unknown option '--bogus'` becomes the same ✖ line every other failure uses. */
    outputError(str, write) {
        // Agents read this stream under --json; leave commander's wording alone there.
        if ((0, output_1.outputOptions)().json)
            return write(str);
        const [first, ...rest] = str.replace(/\n+$/, '').split('\n');
        const message = first.replace(/^error:\s*/, '');
        const lines = [`\n${ui_1.c.danger(ui_1.c.bold(`${ui_1.sym.cross} ${message.charAt(0).toUpperCase()}${message.slice(1)}`))}`];
        // Commander parenthesises its suggestion: `(Did you mean login?)`.
        for (const line of rest)
            if (line.trim())
                lines.push(`${INDENT}${ui_1.c.muted(line.trim().replace(/^\((.*)\)$/, '$1'))}`);
        write(`${lines.join('\n')}\n`);
    },
};
//# sourceMappingURL=program.js.map