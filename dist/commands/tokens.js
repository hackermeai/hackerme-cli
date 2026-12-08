"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerTokens = registerTokens;
const context_1 = require("../core/context");
const weblinks_1 = require("../core/weblinks");
const scan_types_1 = require("../core/scan-types");
const output_1 = require("../core/output");
const ui_1 = require("../core/ui");
function registerTokens(program) {
    program
        .command('tokens')
        .description('Show your token balance and what it can pay for')
        .addHelpText('after', [
        '',
        'Tokens are the spendable balance. `locked` is already committed to dated',
        'future scans — you own it, but cannot spend it now.',
        '',
        'A plan may also grant per-scan-type allotments, which are used before',
        'tokens are. Those are listed separately.',
    ].join('\n'))
        .action(async (_flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const info_ = await ctx.client.request({
            path: '/api/billing',
            ...(0, context_1.credHeaders)(cred),
        });
        // Prices are per-deployment, so "what does this buy" is computed from the
        // live config rather than assumed.
        const prices = new Map();
        const config = await ctx.client.request({ path: '/api/billing/config' }).catch(() => null);
        for (const p of config?.products ?? []) {
            if (p?.type === 'scan' && p.id)
                prices.set(String(p.id), Number(p.price));
        }
        const allotments = (info_.allotments ?? []).filter((a) => a.available > 0 || a.locked > 0);
        const affordable = scan_types_1.SCAN_TYPES
            .filter((t) => prices.has(t) && prices.get(t) > 0)
            .map((t) => ({ type: t, count: Math.floor(info_.tokens / prices.get(t)) }));
        (0, output_1.ok)({
            tokens: info_.tokens,
            tokens_locked: info_.tokens_locked,
            tokens_total: info_.tokens_total,
            plans: info_.plans ?? [],
            allotments,
            affordable_scans: Object.fromEntries(affordable.map((a) => [a.type, a.count])),
            buy_url: (0, weblinks_1.buildWebUrl)(ctx.webUrl, 'buy-tokens'),
        }, () => {
            const buyUrl = (0, weblinks_1.buildWebUrl)(ctx.webUrl, 'buy-tokens');
            const canRun = affordable.filter((a) => a.count > 0);
            const allotted = allotments.reduce((n, a) => n + (Number(a.available) || 0), 0);
            const blocks = [(0, ui_1.title)('Tokens', { meta: info_.plans?.length ? (0, ui_1.pill)(`${info_.plans.join(', ')} plan`, 'brand') : ui_1.c.muted('no plan') })];
            // The hero: what can be spent right now. Orange only when there is
            // something to spend - a big orange zero reads as an alarm.
            const hero = info_.tokens > 0 ? ui_1.c.accent(ui_1.c.bold(String(info_.tokens))) : ui_1.c.bold(String(info_.tokens));
            blocks.push('', `  ${hero} ${ui_1.c.muted(`token${info_.tokens === 1 ? '' : 's'} available to spend`)}`);
            if (info_.tokens_locked > 0) {
                // Explain it rather than just printing it — "locked" reads as a
                // problem otherwise.
                blocks.push('', (0, ui_1.kv)([
                    ['Locked', `${ui_1.c.bold(String(info_.tokens_locked))}  ${ui_1.c.muted('committed to scheduled scans')}`],
                    ['Total owned', String(info_.tokens_total)],
                ]));
            }
            if (allotments.length) {
                blocks.push('', (0, ui_1.section)('Plan allotments', { count: allotments.length }), ui_1.c.muted('  Spent before tokens, one per scan of that tier.'), '');
                blocks.push((0, ui_1.table)(allotments, [
                    { header: 'Tier', value: (a) => a.scan_type },
                    { header: 'Available', value: (a) => (a.available > 0 ? ui_1.c.bold(String(a.available)) : ui_1.c.faint('0')), align: 'right' },
                    { header: 'Locked', value: (a) => (a.locked > 0 ? String(a.locked) : ui_1.c.faint('—')), align: 'right' },
                    { header: 'Resets', value: (a) => (a.resets_at ? `${shortDay(a.resets_at)} ${ui_1.c.muted(`(${(0, ui_1.relativeTime)(a.resets_at)})`)}` : ui_1.c.faint('never')) },
                ]));
            }
            if (affordable.length) {
                // With nothing affordable a "you can run" column is six rows of "no",
                // so the section collapses to the price list.
                blocks.push('', (0, ui_1.section)(canRun.length ? 'What your tokens buy' : 'Scan prices'), '');
                blocks.push((0, ui_1.table)(affordable, [
                    { header: 'Tier', value: (a) => a.type },
                    { header: 'Price', value: (a) => `${prices.get(a.type)} ${ui_1.c.muted(`token${prices.get(a.type) === 1 ? '' : 's'}`)}`, align: 'right' },
                    ...(canRun.length ? [{
                            header: 'You can run',
                            value: (a) => (a.count > 0 ? `${ui_1.c.bold(String(a.count))} scan${a.count === 1 ? '' : 's'}` : ui_1.c.faint('not enough')),
                        }] : []),
                ]));
            }
            if (!canRun.length) {
                blocks.push('');
                if (allotted > 0) {
                    blocks.push(`${ui_1.c.brand(ui_1.sym.info)} ${ui_1.c.bold(`Your plan still covers ${allotted} scan${allotted === 1 ? '' : 's'}`)} ${ui_1.c.muted('- see allotments above')}`);
                }
                else {
                    blocks.push(`${ui_1.c.warning(ui_1.sym.warn)} ${ui_1.c.bold('Not enough tokens for any scan tier')}`);
                    blocks.push(`  ${ui_1.c.muted('Buy more at')} ${(0, ui_1.link)(buyUrl)}`);
                }
            }
            blocks.push('', (0, ui_1.nextSteps)([
                ...(canRun.length || allotted > 0 ? [['hackerme scan create --target <url>', 'start a scan']] : []),
                ['hackerme open buy-tokens', 'buy tokens in your browser'],
            ]));
            (0, ui_1.print)(...blocks);
        });
    });
}
/** `Oct 1, 2026` - a reset date has no meaningful time of day. */
function shortDay(input) {
    const d = new Date(input);
    if (!Number.isFinite(d.getTime()))
        return String(input);
    return `${d.toLocaleString('en-US', { month: 'short' })} ${d.getDate()}, ${d.getFullYear()}`;
}
//# sourceMappingURL=tokens.js.map