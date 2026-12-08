"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.yellow = void 0;
exports.registerProtection = registerProtection;
const context_1 = require("../core/context");
const weblinks_1 = require("../core/weblinks");
const errors_1 = require("../core/errors");
const output_1 = require("../core/output");
Object.defineProperty(exports, "yellow", { enumerable: true, get: function () { return output_1.yellow; } });
const prompt_1 = require("../core/prompt");
const findings_1 = require("../core/findings");
const ui_1 = require("../core/ui");
function registerProtection(program) {
    const protection = program
        .command('protection')
        .description('Daily monitoring for a site (Autopilot)');
    /* ── free: API, no payment ─────────────────────────────────────────────── */
    protection
        .command('free')
        .description('Start free weekly monitoring for a domain')
        .requiredOption('--domain <domain>', 'domain to watch, e.g. example.com')
        .addHelpText('after', [
        '',
        'Free monitoring is a weekly mini-scan with change detection. It needs no',
        'payment, so it is created directly. For daily monitoring and full scans on',
        'change, see `hackerme protection upgrade`.',
    ].join('\n'))
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const res = await quietly(`Starting free monitoring for ${flags.domain}`, () => ctx.client.request({
            method: 'POST',
            path: '/api/protection/free',
            body: { domain: flags.domain },
            ...(0, context_1.credHeaders)(cred),
        }));
        const planId = res.plan_id ?? res.id ?? null;
        (0, output_1.ok)({
            plan_id: planId,
            domain: res.domain ?? flags.domain,
            tier: 'free',
            upgrade_url: (0, weblinks_1.buildWebUrl)(ctx.webUrl, 'protection', { domain: flags.domain }),
        }, () => {
            const domain = res.domain ?? flags.domain;
            (0, ui_1.success)(`Watching ${ui_1.c.bold(domain)} ${ui_1.c.muted('- free, checked weekly')}`);
            (0, ui_1.print)('', (0, ui_1.kv)([
                planId ? ['Plan', ui_1.c.brand(String(planId))] : null,
                res.first_check ? ['First check', String(res.first_check)] : null,
                ['Includes', 'weekly mini-scan with change detection, finding counts'],
            ]), '', (0, ui_1.nextSteps)([
                ...(planId ? [[`hackerme protection show ${flags.domain}`, 'see what it found']] : []),
                [`hackerme protection upgrade --domain ${flags.domain}`, 'upgrade to daily checks'],
            ]));
        });
    });
    protection
        .command('list')
        .description('List the domains you are monitoring')
        .option('--limit <n>', 'maximum plans to return')
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        // Two endpoints on purpose: the free list returns counts only, and never
        // the per-target finding detail the paid one carries. Keeping them apart
        // is what stops the free tier serving paid detail, so they are queried
        // separately and merged for display only.
        const [free, paid] = await quietly('Loading protection plans', () => Promise.all([
            tolerateNoAccess(ctx.client.request({
                path: '/api/protection/free',
                query: { limit: flags.limit },
                ...(0, context_1.credHeaders)(cred),
            })),
            tolerateNoAccess(ctx.client.request({ path: '/api/protection/plans', token: cred.token })),
        ]));
        const freePlans = normalizeList(free);
        const paidPlans = normalizeList(paid);
        (0, output_1.ok)({
            free: freePlans,
            paid: paidPlans,
            total: freePlans.length + paidPlans.length,
        }, () => {
            if (!freePlans.length && !paidPlans.length) {
                (0, ui_1.print)((0, ui_1.title)('Protection', { meta: ui_1.c.muted('not monitoring anything yet') }), `  ${ui_1.c.muted('Watch a site for changes: weekly for free, or daily on a paid plan.')}`, '', (0, ui_1.nextSteps)([
                    ['hackerme protection free --domain example.com', 'start free weekly monitoring'],
                    ['hackerme protection upgrade --domain example.com', 'or get a link to a paid plan'],
                ]));
                return;
            }
            const total = freePlans.length + paidPlans.length;
            const blocks = [(0, ui_1.title)('Protection', { meta: ui_1.c.muted(`${total} plan${total === 1 ? '' : 's'}`) })];
            if (paidPlans.length) {
                blocks.push('', (0, ui_1.section)('Paid · daily', { count: paidPlans.length }), (0, ui_1.table)(paidPlans, [
                    { header: 'ID', value: (p) => ui_1.c.brand(String(p.id ?? p.plan_id ?? '?')), align: 'right' },
                    { header: 'Domain', value: (p) => String(mainDomain(p) ?? '(unknown)'), shrink: true, minWidth: 14 },
                    { header: 'Status', value: (p) => (p.status ? (0, ui_1.statusText)(p.status) : (0, ui_1.none)('unknown')) },
                    { header: 'Sites', value: (p) => String(p.summary?.total ?? normalizeTargets(p).length), align: 'right' },
                    { header: 'Last check', value: (p) => (0, ui_1.relativeTime)(p.summary?.last_checked_at ?? null) },
                ]));
            }
            if (freePlans.length) {
                blocks.push('', (0, ui_1.section)('Free · weekly', { count: freePlans.length }), (0, ui_1.table)(freePlans, [
                    { header: 'ID', value: (p) => ui_1.c.brand(String(p.id ?? p.plan_id ?? '?')), align: 'right' },
                    { header: 'Domain', value: (p) => String(mainDomain(p) ?? '(unknown)'), shrink: true, minWidth: 14 },
                    { header: 'Findings', value: (p) => severityLine({ counts: p.counts, counts_known: p.counts_known }), shrink: true, minWidth: 15 },
                    { header: 'Last check', value: (p) => (p.awaiting_first_check ? ui_1.c.muted('queued') : (0, ui_1.relativeTime)(p.checked_at ?? null)) },
                    { header: 'Next', value: (p) => (p.next_check_at ? (0, ui_1.relativeTime)(p.next_check_at) : (0, ui_1.none)('pending')) },
                ]));
            }
            // Name a plan they actually have: `show <id>` makes the reader go
            // and find an id, when the row above already tells us one.
            const example = mainDomain(paidPlans[0] ?? freePlans[0]) ?? '<domain>';
            blocks.push('', (0, ui_1.nextSteps)([
                [`hackerme protection show ${example}`, 'sites, status and last checks'],
                ...(paidPlans.length ? [[`hackerme protection findings ${mainDomain(paidPlans[0]) ?? example}`, 'what monitoring found']] : []),
            ]));
            (0, ui_1.print)(...blocks);
        });
    });
    protection
        .command('cancel')
        .description('Stop free monitoring for a plan')
        .requiredOption('--plan-id <domain|id>', 'domain being watched, or a plan id from `hackerme protection list`')
        .option('-y, --yes', 'skip the confirmation prompt')
        .addHelpText('after', '\nOnly cancels FREE plans. A paid plan is a subscription - cancel it from the web app.')
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const { planId: id, plan } = await resolvePlan(ctx, cred, flags.planId, { label: 'Finding the plan' });
        const named = planRef(plan, id);
        if (!flags.yes) {
            if (!(0, prompt_1.isInteractive)()) {
                throw (0, errors_1.localError)('CONFIRMATION_REQUIRED', 'Stopping monitoring ends change detection for that domain. Re-run with --yes to confirm.', errors_1.ExitCode.Usage, [`hackerme protection cancel --plan-id ${named} --yes`]);
            }
            if (!(await (0, prompt_1.confirm)(`Stop monitoring ${named}?`, false))) {
                throw (0, errors_1.localError)('CANCELLED', 'Cancelled - monitoring is unchanged.', errors_1.ExitCode.Usage);
            }
        }
        await quietly(`Stopping monitoring for ${named}`, () => ctx.client.request({
            method: 'POST',
            path: `/api/protection/free/${id}/cancel`,
            ...(0, context_1.credHeaders)(cred),
        }));
        (0, output_1.ok)({ plan_id: id, cancelled: true }, () => {
            (0, ui_1.success)(`Stopped monitoring plan ${ui_1.c.bold(String(id))}`);
            (0, ui_1.print)(`  ${ui_1.c.muted('Change detection for that domain has ended.')}`);
        });
    });
    /* ── reading what monitoring found ─────────────────────────────────────── */
    protection
        .command('show')
        .argument('<domain|plan-id>', 'domain being watched, or a plan id from `hackerme protection list`')
        .description('Plan detail: targets, status and when each was last checked')
        .action(async (ref, _flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const { planId, plan, tier } = await resolvePlan(ctx, cred, ref, { label: 'Loading plan' });
        /* A free plan is deliberately counts-only - the endpoint never returns
           per-target detail, and inventing an empty Targets section for it would
           read as "nothing is being watched" rather than "this tier reports
           counts". So say which tier this is and point at the upgrade. */
        const targets = normalizeTargets(plan);
        (0, output_1.ok)({
            ...plan,
            tier,
            targets,
            target_count: targets.length,
            manage_url: (0, weblinks_1.buildWebUrl)(ctx.webUrl, 'protection', { domain: mainDomain(plan) }),
        }, () => {
            const domain = mainDomain(plan);
            const heading = `Plan ${planId}${domain ? ` · ${domain}` : ''}`;
            if (tier === 'free') {
                const counts = plan.counts ?? {};
                (0, ui_1.print)(
                /* Above the findings, deliberately. A free plan reports real
                   numbers from a fifth of the checks, and a reader who meets the
                   counts first will read them as the whole picture. */
                '', `  ${ui_1.c.danger(ui_1.c.bold(`${ui_1.sym.warn} Free monitoring runs only about 20% of the checks.`))}`, `  ${ui_1.c.danger('Anything the other 80% would find is not counted below, and you get')}`, `  ${ui_1.c.danger('names only — a paid plan shows where each vulnerability is and how to fix it.')}`, '', (0, ui_1.title)(heading, { meta: (0, ui_1.pill)('free', 'muted'), subtitle: 'Weekly check · counts and names' }), '', (0, ui_1.kv)([
                    ['Findings', severityLine({ counts, counts_known: plan.counts_known })],
                    plan.security_score != null && ['Score', (0, ui_1.scoreText)(Number(plan.security_score))],
                    ['Last check', plan.awaiting_first_check ? ui_1.c.muted('first check queued') : whenText(plan.checked_at)],
                    plan.next_check_at && ['Next check', whenText(plan.next_check_at)],
                    plan.changed_since_last_week != null && ['Changed', plan.changed_since_last_week ? `${ui_1.c.warning(ui_1.sym.warn)} since last week` : ui_1.c.muted('not since last week')],
                    plan.activated_at && ['Activated', whenText(plan.activated_at)],
                ]), 
                /* The titles the free tier is entitled to, always listed - the
                   counts alone tell a reader how worried to be but not what about,
                   and the names are already in the plan the list endpoint returned
                   (protection-free.service: freeFindingTitles). */
                ...freeFindingSection(plan), '', (0, ui_1.nextSteps)([
                    [`hackerme protection upgrade --domain ${domain ?? '<domain>'}`, 'see where each one is, and how to fix it'],
                ]));
                return;
            }
            const manageUrl = (0, weblinks_1.buildWebUrl)(ctx.webUrl, 'protection', { domain });
            (0, ui_1.print)((0, ui_1.title)(heading, {
                meta: plan.status ? (0, ui_1.statusText)(plan.status) : undefined,
                subtitle: `Paid · checked daily · ${targets.length} watched site${targets.length === 1 ? '' : 's'}`,
            }), '', (0, ui_1.kv)([
                plan.activated_at && ['Activated', whenText(plan.activated_at)],
                plan.summary?.last_checked_at && ['Last check', whenText(plan.summary.last_checked_at)],
                plan.cycle_end && [Number(plan.recurring) === 0 ? 'Ends' : 'Renews', whenText(plan.cycle_end)],
            ]), targets.length > 0 && '', targets.length > 0 && (0, ui_1.section)('Watched sites', { count: targets.length }), targets.length > 0 && siteList(targets.map((t) => ({
                id: t.id,
                label: String(t.target_url ?? t.target_key ?? t.host ?? '?'),
                tag: t.is_main ? 'main' : undefined,
                state: targetState(t),
                score: t.security_score,
                detail: `${severityLine({ counts: t.counts, counts_known: t.counts_known })}${ui_1.c.muted(` · ${t.last_checked_at || t.checked_at ? `checked ${(0, ui_1.relativeTime)(t.last_checked_at ?? t.checked_at)}` : 'not checked yet'}`)}`,
            }))), '', (0, ui_1.nextSteps)([
                [`hackerme protection findings ${planRef(plan, planId)}`, 'findings per site'],
            ]), '', `${ui_1.c.muted('Manage in the web app')}  ${(0, ui_1.link)(manageUrl)}`);
        });
    });
    protection
        .command('findings')
        .argument('<domain|plan-id>', 'domain being watched, or a plan id')
        .description('What monitoring has found, per watched site')
        .option('--target-id <id>', 'only this watched site')
        .option('--limit <n>', 'maximum rows')
        .option('--compact', 'one line per finding, without the detail')
        .action(async (ref, flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        /* Resolved in full, never `needPlan: false`, because the tier decides
           whether this command may run at all - and answering that here costs one
           listing but turns a bare 402 into a sentence that names the two commands
           that move the reader forward. The API refuses free plans too; this is
           the courtesy, not the gate. */
        const { planId, plan, tier } = await resolvePlan(ctx, cred, ref, { label: 'Finding the plan' });
        if (tier === 'free') {
            const named = planRef(plan, planId);
            throw (0, errors_1.localError)('UPGRADE_REQUIRED', `Findings are part of the paid watch. The free watch on ${named} reports how many issues are open and what they are called, not where they are or how to fix them.`, errors_1.ExitCode.PaymentRequired, [`hackerme protection show ${named}`, `hackerme protection upgrade --domain ${named}`], { plan_id: planId, domain: mainDomain(plan) ?? null, tier: 'free' });
        }
        const load = (targetId) => ctx.client.request({
            path: `/api/protection/plans/${planId}/findings`,
            query: { target_id: targetId, limit: flags.limit },
            ...(0, context_1.credHeaders)(cred),
        });
        let res = await quietly('Loading findings', () => load(flags.targetId));
        let rows = normalizeList(res);
        /* ONE SITE, MID-SCAN: fetch what the daily check saw, rather than printing
           a page of zeros and a command to run next.
           The plan view is built from completed scans only, so while the first full
           scan runs it reports nothing for every site - but the per-site view falls
           back to the daily mini-scan and usually has plenty. With a single watched
           site there is no ambiguity about which one the reader meant, so the second
           request is simply made. `mode` in the payload still says which view came
           back, so a JSON consumer is never misled about what it is holding. */
        if (!flags.targetId && res?.mode === 'targets' && rows.length === 1) {
            const only = rows[0];
            const midScan = only?.counts_known === false || !only?.scan_id;
            if (midScan && only?.target_id != null) {
                const drilled = await quietly('Loading the daily check', () => load(only.target_id).catch(() => null));
                if (drilled && normalizeList(drilled).length) {
                    res = drilled;
                    rows = normalizeList(drilled);
                    flags.targetId = String(only.target_id);
                }
            }
        }
        (0, output_1.ok)({
            plan_id: planId,
            mode: res?.mode ?? null,
            total: res?.total ?? rows.length,
            sites_with_findings: res?.sites_with_findings ?? null,
            counts: res?.counts_on_page ?? null,
            rows,
            count: rows.length,
        }, () => {
            const oneSite = res?.mode === 'findings';
            if (!rows.length) {
                // "No rows" is not the same claim as "your site is clean". Say which
                // one this is, and never imply the stronger one.
                (0, ui_1.print)((0, ui_1.title)(oneSite ? String(res?.target_url ?? res?.target ?? `Plan ${planId}`) : `Findings · plan ${planId}`), `  ${ui_1.c.muted(res?.total === 0 ? 'No sites on this plan yet.' : 'Nothing recorded for this site yet - if a scan is still running, try again shortly.')}`);
                return;
            }
            if (oneSite) {
                // One watched site: the rows are findings, not sites.
                /* `findings_source` says which observation these rows came from: the
                   deep scan named by scan_id, or the daily mini-scan shown while that
                   scan is still running. Printing "not scanned yet" above a list of
                   real findings is the same false all-clear as the plan view's zeros. */
                const source = String(res?.findings_source ?? '');
                const scanned = res?.completed_at
                    ? `scanned ${(0, ui_1.relativeTime)(res.completed_at)}`
                    : source === 'daily'
                        ? 'from the daily check · full scan still running'
                        : 'not scanned yet';
                const total = Number(res?.total ?? rows.length);
                (0, ui_1.print)((0, ui_1.title)(String(res?.target_url ?? res?.target ?? `target ${res?.target_id ?? '?'}`), {
                    meta: res?.security_score != null ? `${ui_1.c.muted('score')} ${(0, ui_1.scoreText)(Number(res.security_score))}` : undefined,
                    subtitle: `Plan ${planId} · ${scanned} · ${total} finding${total === 1 ? '' : 's'}`,
                }), '', `  ${severityLine(res)}`, '', 
                /* Expanded by default, because this view is the drill-in: the
                   reader asked about one site and wants what the report shows -
                   what it is, where it is, how to fix it. `--compact` is for
                   skimming a long list. */
                ...(0, findings_1.findingList)(rows, { detail: !flags.compact && (0, findings_1.hasDetail)(rows) }), total > rows.length && '', total > rows.length && `  ${ui_1.c.muted(`Showing ${rows.length} of ${total}. Use --limit to see more.`)}`);
                warnIfGated([...rows, { findings_locked: res?.findings_redacted === true }]);
                return;
            }
            const sitesWith = res?.sites_with_findings;
            const total = Number(res?.total ?? rows.length);
            /* THIS VIEW CANNOT SEE THE DAILY CHECK.
               `counts_known` is false while a site has no completed full scan, and
               in that state every count here is 0 because there is no scan row to
               read - not because the site is clean. The daily mini-scan has usually
               seen plenty by then, and the per-site view (--target-id) falls back
               to it. So a plan whose sites are all mid-scan must say that, and send
               the reader where the findings actually are; printing "0 of 1 site
               reporting findings" over a live critical is a false all-clear. */
            const scanning = rows.filter((r) => r.counts_known === false || !r.scan_id);
            const allScanning = scanning.length === rows.length && rows.length > 0;
            const observed = scanning.filter((r) => r.last_checked_at);
            (0, ui_1.print)((0, ui_1.title)(`Findings · plan ${planId}`, {
                meta: res?.domain ? ui_1.c.muted(String(res.domain)) : undefined,
                subtitle: allScanning
                    ? `${rows.length} site${rows.length === 1 ? '' : 's'} · first full scan still running`
                    : sitesWith != null ? `${sitesWith} of ${total} site${total === 1 ? '' : 's'} reporting findings` : undefined,
            }), allScanning && observed.length > 0 && '', allScanning && observed.length > 0 &&
                `  ${ui_1.c.warning(ui_1.sym.warn)} ${ui_1.c.muted('Counts below are from the full scan, which has not finished. The daily check has already')}`, allScanning && observed.length > 0 &&
                `  ${ui_1.c.muted(`seen this site - open it with ${ui_1.c.brand(`--target-id ${observed[0].target_id}`)} to read what it found.`)}`, 
            /* Only when it has something to say. `counts_on_page` is a rollup of
               the per-site counts, so while every site is mid-scan it is all
               zeros - and severityLine would render that as "no findings
               recorded", directly under a warning that says the opposite. */
            hasAnyCount(res?.counts_on_page) && '', hasAnyCount(res?.counts_on_page) && `  ${severityLine({ counts: res.counts_on_page, counts_known: true })}`, '', siteList(rows.map((r) => ({
                id: r.target_id,
                label: String(r.target_url ?? r.target ?? r.target_key ?? `target ${r.target_id ?? '?'}`),
                tag: r.is_main ? 'main' : undefined,
                score: r.security_score,
                detail: r.counts_known === false || !r.scan_id
                    ? `${ui_1.c.info('full scan running')}${ui_1.c.muted(` · ${r.last_checked_at ? `daily check ${(0, ui_1.relativeTime)(r.last_checked_at)}` : 'not checked yet'}`)}`
                    : `${severityLine(r)}${ui_1.c.muted(` · ${r.last_checked_at ? `checked ${(0, ui_1.relativeTime)(r.last_checked_at)}` : 'not checked yet'}`)}`,
            }))));
            warnIfGated(rows);
            (0, ui_1.print)('', (0, ui_1.nextSteps)([
                [`hackerme protection findings ${res?.domain ?? planId} --target-id ${rows[0]?.target_id ?? '<id>'}`, 'one site in detail'],
            ]));
        });
    });
    /* ── targets: a price change, so the browser owns it ───────────────────── */
    const targets = protection
        .command('targets')
        .description('Add or remove watched sites on a paid plan');
    targets
        .command('add')
        .description('Get a link to add a watched site to a plan')
        .requiredOption('--plan-id <id>', 'plan id')
        .option('--launch', 'open the link in the default browser')
        .addHelpText('after', [
        '',
        'Adding a site RAISES the recurring price of the plan, so it is a billing',
        'change, not a settings change. It happens in your browser, on a page that',
        'shows you the new price before you agree to it.',
    ].join('\n'))
        .action(async (flags, cmd) => {
        await targetRedirect(cmd, flags, 'add');
    });
    targets
        .command('remove')
        .description('Get a link to remove a watched site from a plan')
        .requiredOption('--plan-id <id>', 'plan id')
        .option('--target-id <id>', 'link straight to this watched site')
        .option('--launch', 'open the link in the default browser')
        .addHelpText('after', [
        '',
        'Removing a site LOWERS the recurring price, which is still a change to what',
        'you are billed - so it is confirmed in your browser rather than here.',
    ].join('\n'))
        .action(async (flags, cmd) => {
        await targetRedirect(cmd, flags, 'remove');
    });
    /* ── paid: hand over a link, buy nothing ───────────────────────────────── */
    protection
        .command('upgrade')
        .description('Upgrade a domain to a paid plan: daily checks and full scans')
        .requiredOption('--domain <domain>', 'domain to protect, e.g. example.com')
        .option('--launch', 'open the link in the default browser')
        .addHelpText('after', [
        '',
        'This does NOT charge anything. A paid plan is a subscription, so it is',
        'bought in your browser on a page you can see, with your card handled by',
        "Stripe's hosted checkout - never by this CLI.",
    ].join('\n'))
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        // Quote first when the API will give one, so the user sees the price
        // before leaving the terminal. Never fatal: this is a courtesy, and the
        // real price is shown on the page they are about to open.
        const quote = await quietly('Getting a price estimate', () => ctx.client
            .request({
            method: 'POST',
            path: '/api/protection/quote',
            body: { domain: flags.domain },
            ...(0, context_1.credHeaders)(cred),
        })
            .catch(() => null));
        const url = (0, weblinks_1.buildWebUrl)(ctx.webUrl, 'protection', { domain: flags.domain });
        let launched = false;
        if (flags.launch)
            launched = launchIfPossible(url);
        (0, output_1.ok)({
            domain: flags.domain,
            url,
            launched,
            quote: quote ?? null,
            note: 'Payment happens in the browser. This command charges nothing.',
        }, () => {
            const cents = quote?.recurring_cents ?? quote?.monthly_cents;
            (0, ui_1.print)((0, weblinks_1.renderHandoff)({
                heading: `Protection for ${flags.domain}`,
                why: 'A paid plan is a subscription, so you buy it in your browser.',
                details: typeof cents === 'number'
                    ? [['Estimated', `${ui_1.c.bold(`$${(cents / 100).toFixed(2)}`)} ${ui_1.c.muted('/ month · confirmed on the page before you pay')}`]]
                    : undefined,
                url,
                launched,
                reassurance: [
                    `Nothing has been charged. ${flags.domain} is already filled in.`,
                    "Card details go to Stripe's hosted checkout, never to this CLI.",
                ],
                command: `hackerme protection upgrade --domain ${flags.domain}`,
            }));
        });
    });
}
/**
 * Tolerate "this tier is not available to you", and NOTHING else.
 *
 * The two list endpoints are queried together, and an account may legitimately
 * be barred from one of them - that is an empty section, not an error. But a
 * blanket catch would turn an unreachable API or an expired session into the
 * words "not monitoring anything", which for a monitoring product is the worst
 * possible lie: the user concludes their protection is gone when in fact we
 * simply could not ask. So only 403/404 become empty; everything else throws.
 */
async function tolerateNoAccess(p) {
    try {
        return await p;
    }
    catch (e) {
        if (e?.status === 403 || e?.status === 404)
            return null;
        throw e;
    }
}
/**
 * Both target commands do the same thing: resolve the plan so the link lands on
 * the right builder, then hand it over. Neither ever mutates the plan.
 */
async function targetRedirect(cmd, flags, mode) {
    const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
    const cred = (0, context_1.requireCredential)(ctx);
    const planId = parseId(String(flags.planId), 'plan id');
    // Resolve the plan's main domain so the page opens on the right plan. Best
    // effort: a failure here costs a less precise link, not the command.
    const plans = await ctx.client
        .request({ path: '/api/protection/plans', token: cred.token })
        .then((r) => normalizeList(r))
        .catch(() => []);
    const plan = plans.find((p) => Number(p.id ?? p.plan_id) === planId);
    const targetId = flags.targetId ? parseId(String(flags.targetId), 'target id') : undefined;
    const url = mode === 'remove' && targetId !== undefined
        ? (0, weblinks_1.buildAutopilotSiteUrl)(ctx.webUrl, planId, targetId)
        : (0, weblinks_1.buildWebUrl)(ctx.webUrl, 'protection', { domain: plan ? mainDomain(plan) : undefined });
    let launched = false;
    if (flags.launch)
        launched = launchIfPossible(url);
    (0, output_1.ok)({
        plan_id: planId,
        target_id: targetId ?? null,
        action: mode,
        url,
        launched,
        note: `Changing targets changes the recurring price, so it is confirmed in the browser. Nothing has changed yet.`,
    }, () => {
        (0, ui_1.print)((0, weblinks_1.renderHandoff)({
            heading: mode === 'add' ? `Add a watched site to plan ${planId}` : `Remove a watched site from plan ${planId}`,
            why: mode === 'add'
                ? 'Adding a site raises what you pay, so it is confirmed in your browser.'
                : 'Removing a site lowers what you pay, so it is confirmed in your browser.',
            url,
            launched,
            reassurance: mode === 'add'
                ? ['Nothing has changed yet.', 'The page shows the new price before you agree to it.']
                : 'Nothing has changed yet.',
            command: `hackerme protection targets ${mode} --plan-id ${planId}${targetId !== undefined ? ` --target-id ${targetId}` : ''}`,
        }));
    });
}
/* ── naming a plan ──────────────────────────────────────────────────────────
 * A plan is named by its domain - `protection show example.com` - because that
 * is what the user knows. The numeric id still works: it is what `list` prints,
 * what the JSON carries, and what an agent already holds.
 *
 * Anything that is not a plain positive integer is treated as a domain, so a
 * typo'd domain fails as "no plan for that domain" rather than as a bad number.
 */
/** `https://WWW.Example.com/path` → `example.com`, for comparing what users type. */
function domainKey(raw) {
    return String(raw ?? '')
        .trim()
        .toLowerCase()
        .replace(/^[a-z]+:\/\//, '')
        .replace(/^www\./, '')
        .replace(/[/?#].*$/, '')
        .replace(/\.$/, '')
        .replace(/:\d+$/, '');
}
function isPlanId(raw) {
    return /^\d+$/.test(raw.trim());
}
/**
 * Turn what the user typed - a domain or a plan id - into a plan.
 *
 * Both lists are read because `protection list` merges free and paid: resolving
 * against only one of them would fail on exactly the plans the user was just
 * shown. A bare id skips the lookup only when the caller does not need the
 * record itself (`needPlan: false`), which keeps `cancel` a single request.
 */
async function resolvePlan(ctx, cred, raw, opts = {}) {
    const wanted = raw.trim();
    const byId = isPlanId(wanted);
    if (byId && opts.needPlan === false)
        return { planId: Number(wanted) };
    const [paidRes, freeRes] = await quietly(opts.label ?? 'Loading plans', () => Promise.all([
        tolerateNoAccess(ctx.client.request({ path: '/api/protection/plans', ...(0, context_1.credHeaders)(cred) })),
        tolerateNoAccess(ctx.client.request({ path: '/api/protection/free', ...(0, context_1.credHeaders)(cred) })),
    ]));
    const paid = normalizeList(paidRes);
    const free = normalizeList(freeRes);
    const matches = (p) => byId ? Number(p.id ?? p.plan_id) === Number(wanted) : domainKey(mainDomain(p)) === domainKey(wanted);
    const paidPlan = paid.find(matches);
    const freePlan = paid.includes(paidPlan) ? undefined : free.find(matches);
    const plan = paidPlan ?? freePlan;
    if (!plan) {
        /* Not found and not yours are deliberately the same answer, so this can
           never be used to probe which domains another account watches. */
        const known = [...paid, ...free].map((p) => mainDomain(p)).filter(Boolean);
        throw (0, errors_1.localError)('PLAN_NOT_FOUND', byId
            ? `No protection plan ${wanted} on this account.`
            : `No protection plan for ${wanted} on this account.`, errors_1.ExitCode.NotFound, ['hackerme protection list', ...(byId ? [] : [`hackerme protection free --domain ${wanted}`])], byId ? { plan_id: Number(wanted) } : { domain: wanted, watched_domains: known });
    }
    /* Two plans on one domain (a free plan kept alongside a paid one) cannot be
       told apart by name, so ask for the id rather than guessing which was meant. */
    if (!byId) {
        const all = [...paid, ...free].filter(matches);
        if (all.length > 1) {
            throw (0, errors_1.localError)('AMBIGUOUS_DOMAIN', `${wanted} has ${all.length} plans (${all.map((p) => p.id ?? p.plan_id).join(', ')}). Name the plan id instead.`, errors_1.ExitCode.Usage, all.map((p) => `hackerme protection show ${p.id ?? p.plan_id}`), { domain: wanted, plan_ids: all.map((p) => Number(p.id ?? p.plan_id)) });
        }
    }
    return {
        planId: Number(plan.id ?? plan.plan_id),
        plan,
        tier: paidPlan ? 'paid' : 'free',
    };
}
/**
 * What a free plan found, by name.
 *
 * Titles and severities only - that is the free tier, and `protection findings`
 * refuses a free plan outright rather than pretending to have more. Listing them
 * here is the point of the command: counts say how worried to be, names say
 * what about.
 */
function freeFindingSection(plan) {
    const rows = Array.isArray(plan?.findings) ? plan.findings : [];
    if (!rows.length)
        return [];
    const sorted = (0, findings_1.sortBySeverity)(rows);
    return [
        '',
        (0, ui_1.section)('What was found', { count: sorted.length }),
        ...sorted.map((f) => `  ${(0, ui_1.severityBadge)(f?.severity)} ${String(f?.name ?? f?.title ?? 'untitled finding')}`),
        '',
        `  ${ui_1.c.muted('Names only on the free watch. A paid plan shows where each one is, and how to fix it.')}`,
    ];
}
/** How to name this plan back to the user: its domain if it has one. */
function planRef(plan, planId) {
    return mainDomain(plan) ?? String(planId);
}
function parseId(raw, what) {
    const n = Number(raw);
    if (!Number.isInteger(n) || n <= 0) {
        throw (0, errors_1.localError)('INVALID_ID', `The ${what} must be a positive integer, got "${raw}"`, errors_1.ExitCode.Usage);
    }
    return n;
}
function mainDomain(plan) {
    const d = plan?.main_domain ?? plan?.domain ?? plan?.root;
    return d ? String(d) : undefined;
}
/** Targets live under a few different keys depending on the endpoint. */
function normalizeTargets(plan) {
    for (const key of ['targets', 'sites', 'watched']) {
        if (Array.isArray(plan?.[key]))
            return plan[key];
    }
    return [];
}
/** Run a request under a spinner that leaves no trace once it is done. */
async function quietly(message, work) {
    const s = (0, ui_1.spinner)(`${message}…`);
    try {
        return await work();
    }
    finally {
        s.stop();
    }
}
/** `3d ago  Sep 12, 2026 06:00` - relative first, the absolute date for reference. */
function whenText(input) {
    if (input === null || input === undefined || input === '')
        return (0, ui_1.none)('never');
    return `${(0, ui_1.relativeTime)(String(input))}  ${ui_1.c.faint((0, ui_1.shortDate)(String(input)))}`;
}
/**
 * A watched site's state as a pill. Uses the API's own states and never a
 * stronger word: `ok` stays "ok", because "clean" is a claim the data does not
 * make.
 */
function targetState(t) {
    if (t?.scanning)
        return (0, ui_1.pill)('scanning', 'info');
    const tones = { issues: 'accent', changed: 'warning', pending: 'muted', ok: 'success' };
    const labels = { issues: 'findings' };
    const state = String(t?.state ?? '');
    if (!state)
        return (0, ui_1.none)('unknown');
    return (0, ui_1.pill)(labels[state] ?? state, tones[state] ?? 'muted');
}
/**
 * Watched sites as two-line entries. A table cannot hold a full site URL, an id,
 * a state, a score and a severity summary in 80 columns without truncating the
 * URL - which is the one thing a person needs to recognise the row.
 *
 *   101  https://example.com  main                ● findings   score 74
 *        1 critical  1 high · checked 4h ago
 */
function siteList(rows) {
    const idW = Math.max(...rows.map((r) => String(r.id ?? '?').length));
    const heads = rows.map((r) => `${r.label}${r.tag ? `  ${ui_1.c.muted(r.tag)}` : ''}`);
    const headW = Math.max(...heads.map(ui_1.width));
    const stateW = Math.max(0, ...rows.map((r) => (r.state ? (0, ui_1.width)(r.state) : 0)));
    return rows.map((r, i) => {
        const score = r.score != null && r.score !== '' ? `${ui_1.c.muted('score')} ${(0, ui_1.scoreText)(Number(r.score))}` : '';
        const right = [r.state ? (0, ui_1.padEnd)(r.state, stateW) : '', score].filter(Boolean).join('   ');
        const first = `  ${ui_1.c.brand(String(r.id ?? '?').padStart(idW))}  ${ui_1.c.bold((0, ui_1.padEnd)(heads[i], headW))}   ${right}`.replace(/\s+$/, '');
        return `${first}\n  ${' '.repeat(idW)}  ${r.detail}`;
    }).join('\n');
}
/** What an absent `latest` means, in words. */
function notCheckedReason(reason) {
    if (reason === 'plan_activating')
        return 'Still activating: the first check runs shortly, nothing to compare yet.';
    if (reason === 'first_scan')
        return 'This is the first check, so there is nothing to compare it with yet.';
    return reason ? `Nothing to compare yet (${String(reason)}).` : 'Nothing to compare yet.';
}
/**
 * The latest check against the one before it, as a two-point timeline.
 *
 * The API returns the newest capture and a per-category diff against the
 * previous one - not a history - so the timeline is exactly that: now, what
 * moved, and the comparison point. Categories that were not observed are listed
 * separately; "not observed" is not "unchanged".
 */
function timeline(res) {
    const latest = res.latest ?? {};
    const cats = res?.diff?.categories ?? {};
    const changed = Object.entries(cats).filter(([, v]) => v?.changed);
    const skipped = Object.entries(cats).filter(([, v]) => v?.skipped).map(([k]) => k);
    const when = (0, ui_1.relativeTime)(latest.captured_at);
    const whenW = Math.max((0, ui_1.width)(when), 'before'.length);
    const headline = !res.has_previous
        ? 'baseline captured - nothing to compare with yet'
        : res.change_detected
            ? `${changed.length || 'some'} categor${changed.length === 1 ? 'y' : 'ies'} changed`
            : 'no changes since the previous check';
    const out = [`  ${ui_1.c.accent(ui_1.sym.info)} ${(0, ui_1.padEnd)(ui_1.c.bold(when), whenW)}   ${headline}`];
    const catW = Math.max(0, ...changed.map(([k]) => k.length));
    changed.forEach(([k, v], i) => {
        const glyph = i === changed.length - 1 && !skipped.length ? ui_1.sym.corner : ui_1.sym.tee;
        const summary = String(v.summary ?? '').replace(new RegExp(`^${k}:\\s*`), '') || ui_1.c.muted('changed');
        out.push(`  ${ui_1.c.faint(ui_1.sym.vline)} ${ui_1.c.faint(`${glyph}${ui_1.sym.line}`)} ${ui_1.c.warning(k.padEnd(catW))}   ${summary}`);
    });
    if (skipped.length) {
        out.push(`  ${ui_1.c.faint(ui_1.sym.vline)} ${ui_1.c.faint(`${ui_1.sym.corner}${ui_1.sym.line}`)} ${ui_1.c.muted(`not observed this run: ${skipped.join(', ')}`)}`);
    }
    if (res.has_previous) {
        out.push(`  ${ui_1.c.faint(ui_1.sym.vline)}`, `  ${ui_1.c.muted(ui_1.sym.pending)} ${ui_1.c.muted((0, ui_1.padEnd)('before', whenW))}   ${ui_1.c.muted('previous check')}`);
    }
    return out;
}
/**
 * Severity summary for one row.
 *
 * This function deliberately never prints the word "clean".
 *
 * Zero counts have at least three causes here: the site was scanned and nothing
 * was found; the site has never been scanned (`scan_id: null`, which is the
 * normal state between weekly checks); or the counts live on a different object
 * than the one read. Only the first is "clean", and from a row alone the three
 * are hard to tell apart - so the safe wording is what actually happened, and a
 * security claim is never made by default.
 */
/** Whether a counts object carries a single non-zero number. */
function hasAnyCount(counts) {
    if (!counts || typeof counts !== 'object')
        return false;
    return Object.values(counts).some((v) => {
        if (v && typeof v === 'object')
            return hasAnyCount(v);
        return (Number(v) || 0) > 0;
    });
}
function severityLine(r) {
    const ui = ui_1.c;
    const counts = r?.customer_counts?.vulnerability_severity_counts ??
        r?.vulnerability_severity_counts ??
        r?.counts ??
        r;
    const parts = [];
    const add = (n, label, paint) => {
        const v = Number(n) || 0;
        if (v > 0)
            parts.push(paint(`${v} ${label}`));
    };
    add(counts?.critical, 'critical', ui.danger);
    add(counts?.high, 'high', ui.accent);
    add(counts?.medium, 'medium', ui.warning);
    add(counts?.low, 'low', ui.info);
    /* Needs-validation and hardening are counted in their own buckets, not folded
       into a severity - the web app shows them beside the severities and so must
       this, or a site with seven unvalidated findings and no confirmed ones reads
       as "nothing found". Read from the payload's own totals, never re-derived. */
    const cc = r?.customer_counts ?? r;
    add(cc?.validation_required_count ?? counts?.validation_required, 'needs validation', ui.muted);
    add(cc?.hardening_count ?? counts?.hardening, 'hardening', ui.muted);
    add(cc?.info_count ?? counts?.info, 'informational', ui.muted);
    if (parts.length)
        return parts.join('  ');
    // No scan on this row yet - say so rather than implying a result.
    const neverScanned = r?.scan_id === null || r?.scan_id === undefined;
    if (neverScanned && !r?.counts_known)
        return ui.muted('not scanned yet');
    return ui.muted('no findings recorded');
}
/** Counts stay exact while names are gated, so a hidden detail is not "nothing". */
function warnIfGated(rows) {
    const gated = rows.some((r) => r.locked || r.findings_locked || r.high_critical_locked || r.max_cvss_finding_locked || r.redacted === true ||
        (Array.isArray(r.findings) && r.findings.some((f) => f?.redacted === true)));
    if (gated) {
        (0, output_1.warn)('high/critical detail hidden: verify your phone and domain to see it');
    }
}
/**
 * Rows come back under a different key per endpoint: `plans` for plan lists,
 * `targets` for findings in per-site mode, `findings` for a single site.
 *
 * Getting this wrong is not a formatting bug. A key this list does not know
 * renders as "Nothing found yet" - a monitoring tool telling someone their site
 * is clean when it is not. So the keys are enumerated explicitly and a new
 * shape shows up as an obvious empty, never as a silent all-clear.
 */
function normalizeList(res) {
    if (!res)
        return [];
    if (Array.isArray(res))
        return res;
    for (const key of ['plans', 'targets', 'findings', 'items', 'rows', 'data', 'free', 'results']) {
        if (Array.isArray(res[key]))
            return res[key];
    }
    return [];
}
/** Same launcher as `hackerme open`, kept non-fatal. */
function launchIfPossible(url) {
    try {
        // Imported lazily so the common path does not pay for child_process.
        const { spawn } = require('node:child_process');
        const [cmd, args] = process.platform === 'darwin'
            ? ['open', [url]]
            : process.platform === 'win32'
                ? ['cmd', ['/c', 'start', '', url]]
                : ['xdg-open', [url]];
        spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
        return true;
    }
    catch {
        return false;
    }
}
//# sourceMappingURL=protection.js.map