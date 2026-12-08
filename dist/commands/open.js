"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExitCode = exports.localError = void 0;
exports.registerOpen = registerOpen;
exports.purchaseHint = purchaseHint;
const node_child_process_1 = require("node:child_process");
const context_1 = require("../core/context");
const weblinks_1 = require("../core/weblinks");
const errors_1 = require("../core/errors");
Object.defineProperty(exports, "localError", { enumerable: true, get: function () { return errors_1.localError; } });
Object.defineProperty(exports, "ExitCode", { enumerable: true, get: function () { return errors_1.ExitCode; } });
const output_1 = require("../core/output");
const ui_1 = require("../core/ui");
/*
 * `hackerme open` - hand the user a link into the web app.
 *
 * Everything that takes a payment lives behind one of these links rather than in
 * the CLI. The user completes the purchase in their own browser, where they can
 * see what they are buying and Stripe's hosted page handles the card. Nothing
 * sensitive passes through the terminal or an agent's context.
 *
 * PRINTS by default and only launches a browser with --launch. An agent running
 * this should be showing the user a link, not silently opening windows on their
 * machine.
 */
function registerOpen(program) {
    program
        .command('open')
        .argument('[page]', `page to link to (${(0, weblinks_1.targetNames)().join(', ')})`)
        .description('Print a link into the web app (use --launch to open a browser)')
        .option('--domain <domain>', 'pre-fill a domain, where the page accepts one')
        .option('--launch', 'open the link in the default browser')
        .addHelpText('after', [
        '',
        'Pages:',
        ...Object.entries(weblinks_1.WEB_TARGETS).map(([name, t]) => `  ${name.padEnd(12)} ${t.description}${t.takesDomain ? '  [--domain]' : ''}`),
        '',
    ].join('\n'))
        .action(async (page, flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        // No page named: list what is available rather than guessing.
        if (!page) {
            (0, output_1.ok)({
                web_url: ctx.webUrl,
                pages: Object.entries(weblinks_1.WEB_TARGETS).map(([name, t]) => ({
                    page: name,
                    description: t.description,
                    takes_domain: !!t.takesDomain,
                    url: (0, weblinks_1.buildWebUrl)(ctx.webUrl, name),
                })),
            }, () => {
                // Grouped so the purchase pages read as one set - they are the reason
                // this command exists - rather than a flat list to scan.
                const groups = new Map();
                for (const entry of Object.entries(weblinks_1.WEB_TARGETS)) {
                    const group = entry[1].group ?? 'Other';
                    groups.set(group, [...(groups.get(group) ?? []), entry]);
                }
                const nameWidth = Math.max(...Object.keys(weblinks_1.WEB_TARGETS).map((n) => n.length));
                const blocks = [(0, ui_1.title)('Web app', { meta: ui_1.c.muted(ctx.webUrl) })];
                for (const [group, pages] of groups) {
                    blocks.push('', (0, ui_1.section)(group));
                    for (const [name, t] of pages) {
                        const domain = t.takesDomain ? `  ${ui_1.c.muted('--domain')}` : '';
                        blocks.push(`  ${(0, ui_1.cmd)((0, ui_1.padEnd)(name, nameWidth))}   ${t.description}${domain}`);
                    }
                }
                blocks.push('', (0, ui_1.nextSteps)([
                    ['hackerme open <page>', 'print the link'],
                    ['hackerme open <page> --launch', 'open it in your browser'],
                ]));
                (0, ui_1.print)(...blocks);
            });
            return;
        }
        const url = (0, weblinks_1.buildWebUrl)(ctx.webUrl, page, { domain: flags.domain });
        const target = weblinks_1.WEB_TARGETS[page];
        let launched = false;
        if (flags.launch)
            launched = launchBrowser(url);
        (0, output_1.ok)({ page, url, domain: flags.domain ?? null, description: target.description, launched }, () => {
            const typed = `hackerme open ${page}${flags.domain ? ` --domain ${flags.domain}` : ''}`;
            (0, ui_1.print)((0, weblinks_1.renderHandoff)({
                heading: target.description,
                why: flags.domain ? `Opens with ${flags.domain} already filled in.` : undefined,
                url,
                launched,
                command: typed,
            }));
        });
    });
}
/**
 * Open a URL with the platform's handler.
 *
 * Detached and with stdio ignored so the CLI does not sit waiting on a browser
 * process, and a failure is reported rather than thrown: the URL has already
 * been printed, so not launching is a downgrade, not a failure.
 */
function launchBrowser(url) {
    const [cmd, args] = process.platform === 'darwin'
        ? ['open', [url]]
        : process.platform === 'win32'
            // `start` is a cmd builtin, and the empty "" is the window title -
            // without it cmd treats a quoted URL as the title and opens nothing.
            ? ['cmd', ['/c', 'start', '', url]]
            : ['xdg-open', [url]];
    try {
        (0, node_child_process_1.spawn)(cmd, args, { detached: true, stdio: 'ignore' }).unref();
        return true;
    }
    catch {
        return false;
    }
}
/** Shared by other commands that need to point at a purchase page. */
function purchaseHint(ctx, page, domain) {
    return (0, weblinks_1.buildWebUrl)(ctx.webUrl, page, { domain });
}
//# sourceMappingURL=open.js.map