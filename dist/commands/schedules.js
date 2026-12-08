"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSchedules = registerSchedules;
const context_1 = require("../core/context");
const weblinks_1 = require("../core/weblinks");
const output_1 = require("../core/output");
const ui_1 = require("../core/ui");
/*
 * `hackerme schedules` - a signpost, not an implementation.
 *
 * Recurring scans are inseparable from billing: the API refuses any frequency
 * other than one-off without a plan (400 RECURRING_REQUIRES_PLAN), because a
 * schedule commits to spending tokens on dates in the future. Building a
 * schedule editor here would therefore be building a purchase flow here, which
 * is exactly what this CLI does not do.
 *
 * So this command does the honest thing: it says where schedules live and gets
 * the user there in one step.
 */
function registerSchedules(program) {
    program
        .command('schedules')
        .description('Open recurring scheduled scans in the web app')
        .option('--launch', 'open the link in the default browser')
        .addHelpText('after', [
        '',
        'Scheduling is managed in the web app. Recurring scans require a plan, so',
        'creating one is part of a purchase - and this CLI never takes payments.',
        '',
        'For a single scan right now, use `hackerme scan create` instead.',
    ].join('\n'))
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const url = (0, weblinks_1.buildWebUrl)(ctx.webUrl, 'schedules');
        let launched = false;
        if (flags.launch) {
            try {
                const { spawn } = require('node:child_process');
                const [c, a] = process.platform === 'darwin'
                    ? ['open', [url]]
                    : process.platform === 'win32'
                        ? ['cmd', ['/c', 'start', '', url]]
                        : ['xdg-open', [url]];
                spawn(c, a, { detached: true, stdio: 'ignore' }).unref();
                launched = true;
            }
            catch {
                launched = false;
            }
        }
        (0, output_1.ok)({ url, launched, managed_in: 'web' }, () => {
            (0, ui_1.print)((0, weblinks_1.renderHandoff)({
                heading: 'Scheduled scans',
                why: 'Recurring scans need a plan, so they are managed in the web app.',
                url,
                launched,
                command: 'hackerme schedules',
                steps: [['hackerme scan create --target <url>', 'or run a single scan now']],
            }));
        });
    });
}
//# sourceMappingURL=schedules.js.map