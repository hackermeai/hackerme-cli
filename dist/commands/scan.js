"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerScan = registerScan;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const findings_1 = require("../core/findings");
const context_1 = require("../core/context");
const step_up_1 = require("../core/step-up");
const scan_types_1 = require("../core/scan-types");
const weblinks_1 = require("../core/weblinks");
const errors_1 = require("../core/errors");
const output_1 = require("../core/output");
const prompt_1 = require("../core/prompt");
const ui_1 = require("../core/ui");
function registerScan(program) {
    const scan = program.command('scan').description('Run security scans and read their results');
    /* ── create ────────────────────────────────────────────────────────────── */
    scan
        .command('create')
        .description('Start a scan against a target you are authorized to test')
        .requiredOption('--target <url>', 'target URL or hostname, e.g. https://example.com')
        .option('--type <type>', `scan tier (${scan_types_1.SCAN_TYPES.join(', ')}); prompts if omitted`)
        .option('--authorized-by <name>', 'record a named attestation that you are authorized to test this target')
        .option('--watch', 'wait for the scan to finish')
        .option('--interval <seconds>', 'poll interval when watching', '10')
        /* NOT --timeout: the root declares `--timeout <ms>` for the HTTP request,
           and a same-named option here wins in optsWithGlobals, so `--timeout 600`
           silently set a 600ms request timeout and the watch died with exit 9. */
        .option('--max-wait <seconds>', 'give up waiting after this long', '1800')
        .addHelpText('after', [
        '',
        'Scan tiers:',
        ...scan_types_1.SCAN_TYPES.map((t) => `  ${t.padEnd(9)} ${scan_types_1.SCAN_TYPE_SUMMARY[t]}`),
        '',
        'AUTHORIZATION',
        '  --authorized-by is optional. When given, the scan is stamped with that name,',
        '  your IP and the time - an on-record attestation that you were permitted to',
        '  test the target. Useful for client work and audit trails; the web app does',
        '  not record one at all.',
        '',
        '  It is never defaulted and never inferred. If an AI agent is driving this,',
        '  it is instructed to ask you before naming you.',
        '',
    ].join('\n'))
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const scanType = await resolveScanType(ctx, flags.type);
        /* Optional, and deliberately so.
         *
         * The API defaults `authorized` to false and the web app never sends it,
         * so requiring it here would have invented friction the product does not
         * have - and punished the human typing the command to guard against an
         * agent. The guard against an agent attesting on someone's behalf belongs
         * in the skill's instructions, which is where it lives.
         *
         * When a name IS given it is recorded with the caller's IP and the time,
         * which is more than the web app captures. */
        const authorizedBy = String(flags.authorizedBy || '').trim();
        let res;
        const queuing = (0, ui_1.spinner)(`Starting a ${scanType} scan of ${ui_1.c.bold(String(flags.target))}`);
        try {
            res = await ctx.client.request({
                method: 'POST',
                path: '/api/scans',
                body: {
                    target_url: flags.target,
                    scan_type: scanType,
                    // Only claim an attestation when one was actually made. There is no
                    // way to send authorized:true without a name, so the flag's presence
                    // IS the attestation and its absence is simply silence.
                    ...(authorizedBy ? { authorized: true, authorized_name: authorizedBy } : {}),
                },
                ...(0, context_1.credHeaders)(cred),
            });
        }
        catch (e) {
            queuing.stop();
            throw enrichPaymentError(e, ctx);
        }
        queuing.stop();
        const charged = chargedText(res, scanType);
        if (!flags.watch) {
            (0, output_1.ok)({
                scan_id: res.scan_id,
                status: res.status,
                scan_type: scanType,
                target: flags.target,
                tokens_used: res.tokens_used ?? null,
                payment_source: res.payment_source ?? null,
                is_rescan: !!res.is_rescan,
                authorized_by: authorizedBy || null,
                next: [`hackerme scan watch ${res.scan_id}`, `hackerme scan get ${res.scan_id}`],
            }, () => {
                const typical = (0, scan_types_1.typicalDuration)(scanType);
                (0, ui_1.print)((0, ui_1.title)(`Scan ${res.scan_id}`, {
                    icon: ui_1.c.success(ui_1.sym.tick),
                    meta: (0, ui_1.statusText)(res.status),
                    subtitle: [fitTarget(String(flags.target), 24), scanType, typical && `usually ${typical}`].filter(Boolean).join(' · '),
                }), '', (0, ui_1.kv)([
                    ['Charged', charged ?? (0, ui_1.none)('not reported')],
                    res.is_rescan && ['Rescan', 'yes'],
                    // Shown only when made. Printing "not recorded" on every scan
                    // would read as a missing step, and it is not one.
                    !!authorizedBy && ['Authorized by', `${authorizedBy}  ${ui_1.c.muted('recorded with your IP and the time')}`],
                ]), '', (0, ui_1.nextSteps)([
                    [`hackerme scan watch ${res.scan_id}`, 'follow it live'],
                    [`hackerme scan get ${res.scan_id}`, 'read the report when it finishes'],
                ]));
            });
            return;
        }
        (0, ui_1.success)(`Scan ${ui_1.c.bold(String(res.scan_id))} ${res.status} ${ui_1.c.muted(`· ${[scanType, charged].filter(Boolean).join(' · ')}`)}`);
        const final = await watchScan(ctx, cred.token, res.scan_id, {
            intervalMs: Number(flags.interval) * 1000,
            timeoutMs: Number(flags.maxWait) * 1000,
        });
        reportFinal(ctx, final);
    });
    /* ── list ──────────────────────────────────────────────────────────────── */
    scan
        .command('list')
        .description('List your scans (summary only, no finding detail)')
        .option('--limit <n>', 'results per page', '20')
        .option('--page <n>', 'page number', '1')
        .option('--status <list>', 'comma-separated: queued,running,complete,failed,cancelled')
        .option('--type <list>', `comma-separated: ${scan_types_1.SCAN_TYPES.join(',')}`)
        .option('--domain <host>', 'exact host to filter by')
        .option('--search <text>', 'free-text match on target, id, type or status')
        .option('--from <YYYY-MM-DD>', 'earliest start date')
        .option('--to <YYYY-MM-DD>', 'latest start date')
        .option('--include-autopilot', 'include scans run by protection plans')
        .action(async (flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const res = await ctx.client.request({
            path: '/api/scans',
            query: {
                limit: flags.limit,
                page: flags.page,
                status: flags.status,
                scan_type: flags.type,
                domain: flags.domain,
                q: flags.search,
                from: flags.from,
                to: flags.to,
                include_autopilot: flags.includeAutopilot ? '1' : undefined,
            },
            ...(0, context_1.credHeaders)(cred),
        });
        (0, output_1.ok)({
            scans: res.scans,
            total: res.total,
            page: res.page,
            limit: res.limit,
            total_pages: res.total_pages,
        }, () => {
            const filtered = ['status', 'type', 'domain', 'search', 'from', 'to'].some((k) => flags[k]);
            const pages = res.total_pages || 1;
            if (!res.scans?.length) {
                if (res.total > 0) {
                    (0, ui_1.print)(`${ui_1.c.muted(ui_1.sym.info)} Nothing on page ${res.page} ${ui_1.c.muted(`- there ${pages === 1 ? 'is 1 page' : `are ${pages} pages`}.`)}`, '', (0, ui_1.nextSteps)([['hackerme scan list', 'back to the first page']]));
                }
                else if (filtered) {
                    (0, ui_1.print)(`${ui_1.c.muted(ui_1.sym.info)} No scans match these filters.`, '', (0, ui_1.nextSteps)([['hackerme scan list', 'list every scan']]));
                }
                else {
                    (0, ui_1.print)((0, ui_1.title)('No scans yet', { subtitle: 'Point HackerMe at a site you are allowed to test.' }), '', (0, ui_1.nextSteps)([
                        ['hackerme scan create --target example.com', 'start your first scan'],
                        ['hackerme scan types', 'compare tiers and prices'],
                    ]));
                }
                return;
            }
            const first = (res.page - 1) * res.limit + 1;
            const last = first + res.scans.length - 1;
            (0, ui_1.print)((0, ui_1.title)('Scans', { meta: ui_1.c.muted(`${first}–${last} of ${res.total}`) }), '', (0, ui_1.table)(res.scans, [
                { header: 'ID', value: (s) => ui_1.c.brand(String(s.id)), align: 'right' },
                { header: 'Target', value: (s) => displayTarget(s.target_url), shrink: true, minWidth: 14 },
                { header: 'Type', value: (s) => String(s.scan_type ?? '') },
                { header: 'Status', value: (s) => (0, ui_1.statusText)(s.status) },
                {
                    header: 'Score',
                    value: (s) => (s.security_score == null ? ui_1.c.faint('—') : (0, ui_1.scoreText)(Number(s.security_score))),
                    align: 'right',
                },
                { header: 'Findings', value: (s) => compactCounts(severityCounts(s, [])) || ui_1.c.faint('—') },
                { header: 'Started', value: (s) => (s.started_at ? ui_1.c.muted((0, ui_1.relativeTime)(s.started_at)) : ui_1.c.faint('—')) },
            ], { gap: 2 }), res.page < pages && '', res.page < pages &&
                (0, ui_1.nextSteps)([
                    [`hackerme scan list --page ${res.page + 1}`, `page ${res.page + 1} of ${pages}`],
                    ['hackerme scan get <id>', 'open a report'],
                ]));
        });
    });
    /* ── get ───────────────────────────────────────────────────────────────── */
    scan
        .command('get')
        .argument('<id>', 'scan id')
        .description('Get a scan report')
        .option('--findings', 'include the full findings, not just the count')
        .option('--detail', 'expand each finding: what it is, where it is, how to fix it (implies --findings)')
        .option('--output <file>', 'write the full report as JSON to a file (implies --findings)')
        .addHelpText('after', [
        '',
        'A report containing critical or high findings may require a fresh SMS',
        'confirmation if you have that protection enabled. The stored grant is',
        'attached automatically; otherwise the error names the command to run.',
        '',
        'High and critical DETAIL is additionally hidden unless your phone is',
        'verified and you have proven you own the domain.',
        '',
    ].join('\n'))
        .action(async (id, flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const scanId = parseScanId(id);
        /* A sensitive report is refused until the user re-confirms by SMS. At a
           terminal that confirmation now happens inline, so `scan get` finishes
           the job it was asked to do rather than printing two commands to run. */
        const res = await (0, step_up_1.withStepUp)(ctx, cred.token, 
        // The spinner lives INSIDE the attempt: withStepUp may stop to prompt
        // for an SMS code between attempts, and must find a clean line.
        (stepUpToken) => whileLoading(`Loading scan ${scanId}`, () => ctx.client.request({
            path: `/api/scans/${scanId}`,
            ...(0, context_1.credHeaders)(cred),
            stepUpToken,
        })), { scope: `view_report:${scanId}` });
        const s = res.scan ?? {};
        const findings = normalizeFindings(s);
        const reportUrl = `${(0, weblinks_1.buildWebUrl)(ctx.webUrl, 'reports')}/${scanId}`;
        // Writing to a file is itself a request for the findings - nobody wants a
        // report file with the findings stripped out of it.
        // --detail and --output both imply the findings themselves.
        const wantFindings = !!flags.findings || !!flags.output || !!flags.detail;
        let writtenTo = null;
        if (flags.output) {
            writtenTo = writeReportFile(flags.output, {
                ...stripFindings(s),
                findings,
                findings_count: findings.length,
                report_url: reportUrl,
                exported_at: new Date().toISOString(),
            });
        }
        (0, output_1.ok)({
            ...stripFindings(s),
            findings_count: findings.length,
            ...(wantFindings ? { findings } : {}),
            report_url: reportUrl,
            ...(writtenTo ? { written_to: writtenTo } : {}),
        }, () => {
            const status = String(s.status ?? 'unknown');
            const steps = [];
            if (!(0, scan_types_1.isTerminal)(status))
                steps.push([`hackerme scan watch ${scanId}`, 'follow it until it finishes']);
            if (status === 'failed' && s.target_url) {
                steps.push([`hackerme scan create --target ${s.target_url}${s.scan_type ? ` --type ${s.scan_type}` : ''}`, 'try it again']);
            }
            if (findings.length && !wantFindings)
                steps.push([`hackerme scan get ${scanId} --findings`, 'list every finding']);
            (0, ui_1.print)(...scanSummary(s, findings, { id: scanId, reportUrl }), wantFindings && findings.length > 0 && findingsList(findings, !!flags.detail), lockNotice(s, findings), steps.length > 0 && `\n${(0, ui_1.nextSteps)(steps)}`);
            if (writtenTo)
                (0, ui_1.success)(`Report written to ${ui_1.c.bold(writtenTo)} ${ui_1.c.muted('(owner-only, mode 0600)')}`);
        });
    });
    /* ── watch ─────────────────────────────────────────────────────────────── */
    scan
        .command('watch')
        .argument('<id>', 'scan id')
        .description('Wait for a scan to finish, reporting status as it changes')
        .option('--interval <seconds>', 'poll interval', '10')
        // See the note on `scan create --max-wait`: `--timeout` is the root's, in ms.
        .option('--max-wait <seconds>', 'give up waiting after this long', '1800')
        .action(async (id, flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const final = await watchScan(ctx, cred.token, parseScanId(id), {
            intervalMs: Number(flags.interval) * 1000,
            timeoutMs: Number(flags.maxWait) * 1000,
        });
        reportFinal(ctx, final);
    });
    /* ── cancel ────────────────────────────────────────────────────────────── */
    scan
        .command('cancel')
        .argument('<id>', 'scan id')
        .description('Cancel a queued or running scan')
        .action(async (id, _flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const scanId = parseScanId(id);
        const res = await ctx.client.request({
            method: 'POST',
            path: `/api/scans/${scanId}/cancel`,
            ...(0, context_1.credHeaders)(cred),
        });
        (0, output_1.ok)({ scan_id: scanId, ...res }, () => {
            (0, ui_1.print)((0, ui_1.title)(`Scan ${scanId} cancelled`, { icon: ui_1.c.success(ui_1.sym.tick) }), '', (0, ui_1.nextSteps)([
                [`hackerme scan get ${scanId}`, 'see where it got to'],
                ['hackerme scan list', 'all your scans'],
            ]));
        });
    });
    /* ── types ─────────────────────────────────────────────────────────────── */
    scan
        .command('types')
        .description('List scan tiers and what each costs')
        .action(async (_flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        // Prices are per-deployment config, so they are read live rather than
        // hardcoded - a stale number here would misstate what a scan costs.
        const config = await ctx.client
            .request({ path: '/api/billing/config' })
            .catch(() => null);
        const priced = new Map();
        for (const p of config?.products ?? []) {
            if (p?.type === 'scan' && p.id)
                priced.set(String(p.id), Number(p.price));
        }
        (0, output_1.ok)({
            types: scan_types_1.SCAN_TYPES.map((t) => ({
                type: t,
                description: scan_types_1.SCAN_TYPE_SUMMARY[t],
                tokens: priced.has(t) ? priced.get(t) : null,
            })),
        }, () => {
            (0, ui_1.print)((0, ui_1.title)('Scan tiers', {
                subtitle: priced.size
                    ? 'Prices are read live from this deployment. Durations are typical, not promised.'
                    : 'Prices could not be loaded right now - check `hackerme tokens` before you scan.',
            }), '', tiersTable(priced), '', (0, ui_1.nextSteps)([
                ['hackerme scan create --target example.com --type deep', 'run a tier'],
                ['hackerme tokens', 'what your balance covers'],
            ]));
        });
    });
}
/**
 * Which tier to run.
 *
 * An explicit --type always wins. With nothing given and a human present, ask -
 * the tiers differ by 10x in both cost and depth, so silently picking one spends
 * the user's tokens on a guess. With nobody to ask, fall back to `standard`,
 * which is the API's own default and the safe middle.
 */
async function resolveScanType(ctx, flag) {
    if (flag)
        return (0, scan_types_1.assertScanType)(String(flag));
    if (!(0, prompt_1.isInteractive)() || ctx.json)
        return 'standard';
    // Prices are per-deployment, so they are read rather than assumed. A failure
    // here costs the price column, not the prompt.
    const priced = new Map();
    const loading = (0, ui_1.spinner)('Loading scan tiers');
    try {
        const config = await ctx.client.request({ path: '/api/billing/config' });
        for (const p of config?.products ?? []) {
            if (p?.type === 'scan' && p.id)
                priced.set(String(p.id), Number(p.price));
        }
    }
    catch { /* prompt without prices */ }
    loading.stop();
    // Each option must stay on one line: the picker redraws by moving the cursor
    // up one row per choice, and a wrapped hint would smear the menu.
    const labelWidth = Math.max(...scan_types_1.SCAN_TYPES.map((t) => t.length));
    const hintWidth = Math.max(10, (0, ui_1.termWidth)() - labelWidth - 8);
    const costWidth = Math.max(0, ...scan_types_1.SCAN_TYPES.map((t) => (priced.has(t) ? (0, ui_1.width)(tokensText(priced.get(t))) : 0)));
    const answer = await (0, prompt_1.promptSelect)('Scan type', scan_types_1.SCAN_TYPES.map((t) => {
        const cost = priced.has(t) ? tokensText(priced.get(t)) : '';
        const parts = [cost && cost.padEnd(costWidth), ((0, scan_types_1.typicalDuration)(t) ?? '').padEnd(7), scan_types_1.SCAN_TYPE_SUMMARY[t]].filter(Boolean);
        return { value: t, label: t, hint: (0, ui_1.truncate)(parts.join('  '), hintWidth) };
    }), { default: 'standard' });
    return (0, scan_types_1.assertScanType)(answer.trim().toLowerCase());
}
/**
 * The tier table. The description is the point of the command, so when the
 * terminal is too narrow to show it whole it moves under its tier instead of
 * being cut off mid-sentence.
 */
function tiersTable(priced) {
    const cost = (t) => (priced.has(t) ? String(priced.get(t)) : ui_1.c.faint('—'));
    const typical = (t) => ui_1.c.muted((0, scan_types_1.typicalDuration)(t) ?? '—');
    const tierWidth = Math.max(...scan_types_1.SCAN_TYPES.map((t) => t.length));
    const descWidth = Math.max(...scan_types_1.SCAN_TYPES.map((t) => scan_types_1.SCAN_TYPE_SUMMARY[t].length));
    const needed = 2 + tierWidth + 2 + (0, ui_1.width)('TOKENS') + 2 + (0, ui_1.width)('TYPICAL') + 2 + descWidth;
    if (needed <= (0, ui_1.termWidth)()) {
        return (0, ui_1.table)([...scan_types_1.SCAN_TYPES], [
            { header: 'Tier', value: (t) => ui_1.c.bold(t) },
            { header: 'Tokens', value: cost, align: 'right' },
            { header: 'Typical', value: typical },
            { header: 'What it does', value: (t) => scan_types_1.SCAN_TYPE_SUMMARY[t] },
        ], { gap: 2 });
    }
    const price = (t) => (priced.has(t) ? tokensText(priced.get(t)) : ui_1.c.faint('price unknown'));
    const priceWidth = Math.max(...scan_types_1.SCAN_TYPES.map((t) => (0, ui_1.width)(price(t))));
    return scan_types_1.SCAN_TYPES.map((t) => {
        return `  ${ui_1.c.bold(t.padEnd(tierWidth))}  ${(0, ui_1.padEnd)(price(t), priceWidth)}  ${ui_1.c.faint(ui_1.sym.dot)}  ${typical(t)}\n  ${' '.repeat(tierWidth)}  ${ui_1.c.muted((0, ui_1.truncate)(scan_types_1.SCAN_TYPE_SUMMARY[t], (0, ui_1.termWidth)() - tierWidth - 4))}`;
    }).join('\n');
}
/* ── helpers ─────────────────────────────────────────────────────────────── */
/**
 * Write the report to disk as JSON, mode 0600.
 *
 * A findings file is an inventory of how to attack the user's own
 * infrastructure, so it is written owner-only rather than at whatever the
 * umask happens to be. Same reasoning as the credential store.
 */
function writeReportFile(target, payload) {
    const resolved = node_path_1.default.resolve(target.replace(/^~(?=$|\/|\\)/, node_os_1.default.homedir()));
    try {
        node_fs_1.default.writeFileSync(resolved, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
        if (process.platform !== 'win32') {
            try {
                node_fs_1.default.chmodSync(resolved, 0o600);
            }
            catch { /* mode from writeFileSync stands */ }
        }
    }
    catch (e) {
        throw (0, errors_1.localError)('OUTPUT_WRITE_FAILED', `Could not write ${resolved}: ${e?.message ?? e}`, errors_1.ExitCode.Usage, [], { path: resolved });
    }
    return resolved;
}
const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];
// Mirrors ui.ts's private severity palette, which is not exported.
const SEVERITY_TONE = {
    critical: 'danger',
    high: 'accent',
    medium: 'warning',
    low: 'info',
    info: 'muted',
};
const colourOn = () => ui_1.c.bold('x') !== 'x';
/** A severity label that lines up in a column: a solid badge, or plain caps without colour. */
function severityLabel(raw) {
    return colourOn() ? (0, ui_1.severityBadge)(raw) : (0, ui_1.normalizeSeverity)(raw).toUpperCase().padEnd(8);
}
/**
 * Findings per severity. Counted from the findings themselves when there are
 * any - a redacted stub still carries its severity, so this stays true for a
 * locked report - and from the scan row's count columns otherwise (the list).
 */
function severityCounts(s, findings) {
    const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    if (findings.length) {
        for (const f of findings)
            counts[(0, ui_1.normalizeSeverity)(f?.severity)]++;
        return counts;
    }
    for (const sev of SEVERITIES)
        counts[sev] = Number(s?.[`${sev}_count`]) || 0;
    return counts;
}
/** `2 critical · 2 high · 3 medium`, zero buckets left out. */
function severityBreakdown(counts) {
    return SEVERITIES.filter((sev) => counts[sev] > 0)
        .map((sev) => (0, ui_1.tone)(SEVERITY_TONE[sev])(`${counts[sev]} ${sev}`))
        .join(ui_1.c.faint(' · '));
}
/** `2C 2H 3M 2L` for a table cell. */
function compactCounts(counts) {
    return SEVERITIES.filter((sev) => sev !== 'info' && counts[sev] > 0)
        .map((sev) => (0, ui_1.tone)(SEVERITY_TONE[sev])(`${counts[sev]}${sev[0].toUpperCase()}`))
        .join(' ');
}
/**
 * The same counts as one proportional bar, worst severity first. Colour is the
 * whole message here, so without colour there is no bar - the numbers beside it
 * already say everything.
 */
function severityBar(counts, barWidth) {
    const total = SEVERITIES.reduce((n, sev) => n + counts[sev], 0);
    if (!total || !colourOn())
        return '';
    let used = 0;
    let out = '';
    for (const sev of SEVERITIES) {
        if (!counts[sev])
            continue;
        const cells = Math.max(1, Math.round((counts[sev] / total) * barWidth));
        const take = Math.min(cells, barWidth - used);
        if (take <= 0)
            break;
        out += (0, ui_1.tone)(SEVERITY_TONE[sev])(ui_1.sym.bar.repeat(take));
        used += take;
    }
    return out;
}
/** A target for a narrow column: `https://` is implied, `http://` is worth seeing. */
function displayTarget(raw) {
    return String(raw ?? '').replace(/^https:\/\//i, '').replace(/\/$/, '');
}
/** The target on a title's subtitle line, leaving `reserve` columns for the rest. */
function fitTarget(raw, reserve) {
    return (0, ui_1.truncate)(displayTarget(raw), Math.max(16, (0, ui_1.termWidth)() - reserve - 4));
}
function tokensText(n) {
    return `${n} token${n === 1 ? '' : 's'}`;
}
function hostOf(raw) {
    const s = String(raw ?? '');
    try {
        return new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`).hostname;
    }
    catch {
        return s;
    }
}
/** What a new scan cost, in the unit it was actually paid in. */
function chargedText(res, scanType) {
    switch (res.payment_source) {
        case 'available':
            return `1 ${scanType} allotment ${ui_1.c.muted('from your plan')}`;
        case 'locked':
            return `1 reserved ${scanType} allotment`;
        case 'industrial':
            return 'included in your plan';
        default:
            return typeof res.tokens_used === 'number' ? tokensText(res.tokens_used) : null;
    }
}
function scanDurationMs(s, fallbackMs) {
    if (Number.isFinite(Number(s?.duration_seconds)) && s?.duration_seconds != null)
        return Number(s.duration_seconds) * 1000;
    const start = Date.parse(s?.started_at ?? '');
    const end = Date.parse(s?.completed_at ?? '');
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start)
        return end - start;
    return fallbackMs ?? null;
}
/**
 * The report header shared by `scan get` and the end of `scan watch`:
 *
 *   ◆ Scan 1042  ● complete
 *     shop.example.com · standard · 6m 12s
 *
 *     Score      58 / 100  Needs work
 *     Findings   10  2 critical · 2 high · 3 medium · 2 low · 1 info
 */
function scanSummary(s, findings, opts) {
    const status = String(s.status ?? 'unknown');
    const took = scanDurationMs(s, opts.elapsedMs);
    const counts = severityCounts(s, findings);
    const total = findings.length || SEVERITIES.reduce((n, sev) => n + counts[sev], 0);
    const subtitle = [
        s.target_url ? fitTarget(String(s.target_url), 30) : null,
        s.scan_type ? String(s.scan_type) : null,
        took !== null && (0, scan_types_1.isTerminal)(status) ? (0, ui_1.duration)(took) : null,
    ].filter(Boolean).join(' · ');
    let findingsCell = null;
    if (total > 0) {
        findingsCell = `${ui_1.c.bold(String(total))}  ${severityBreakdown(counts)}`;
        const bar = severityBar(counts, 32);
        if (bar)
            findingsCell += `\n${' '.repeat(2 + (0, ui_1.width)('Findings') + 3)}${bar}`;
    }
    else if (status === 'complete') {
        findingsCell = `${ui_1.c.success(ui_1.sym.tick)} nothing found`;
    }
    const score = s.security_score == null ? null : Number(s.security_score);
    const scoreCell = score === null || !Number.isFinite(score)
        ? (status === 'complete' ? (0, ui_1.none)('no score') : null)
        : `${(0, ui_1.scoreText)(score)} ${ui_1.c.muted('/ 100')}${s.score_label ? `  ${ui_1.c.muted(String(s.score_label))}` : ''}`;
    const reason = s.fail_reason ?? s.fail_message;
    return [
        (0, ui_1.title)(`Scan ${s.id ?? opts.id}`, { meta: (0, ui_1.statusText)(status), subtitle: subtitle || undefined }),
        '',
        (0, ui_1.kv)([
            scoreCell !== null && ['Score', scoreCell],
            findingsCell !== null && ['Findings', findingsCell],
            status === 'failed' && ['Reason', reason ? ui_1.c.danger(String(reason)) : (0, ui_1.none)('no reason given')],
            !(0, scan_types_1.isTerminal)(status) && ['Progress', ui_1.c.muted('still in progress - results appear when it finishes')],
            s.started_at && ['Started', `${(0, ui_1.shortDate)(s.started_at)}  ${ui_1.c.muted((0, ui_1.relativeTime)(s.started_at))}`],
            opts.reportUrl && ['Report', (0, ui_1.link)(opts.reportUrl)],
        ]),
    ];
}
/**
 * Why some high/critical detail is missing, and the exact steps that unlock it.
 * The API hides it unless BOTH the phone and the domain are verified, and says
 * which of the two is missing - so only the missing ones are listed.
 */
function lockNotice(s, findings) {
    const redactedStubs = findings.filter((f) => f?.redacted === true).length;
    const locked = s.redacted === true || !!s.findings_locked || !!s.locked_count || redactedStubs > 0;
    if (!locked)
        return false;
    const hidden = s.hidden_counts
        ? (Number(s.hidden_counts.critical) || 0) + (Number(s.hidden_counts.high) || 0)
        : redactedStubs || Number(s.locked_count) || 0;
    const host = hostOf(s.target_url);
    const needPhone = s.phone_verified !== true;
    const needDomain = s.domain_verified !== true;
    const why = needPhone && needDomain
        ? 'Verify your phone and prove you own this domain to see them.'
        : needPhone
            ? 'Verify your phone to see them.'
            : 'Prove you own this domain to see them.';
    const steps = [];
    if (needPhone)
        steps.push(['hackerme phone set --phone <number>', 'verify your phone by SMS']);
    if (needDomain)
        steps.push([`hackerme domain add ${host}`, 'prove you own the domain']);
    // A long host would push the explanations off an 80-column screen; the
    // commands matter more, and must stay whole to be copyable.
    const fits = steps.every(([command, note]) => 4 + (0, ui_1.width)(command) + 3 + (0, ui_1.width)(note) <= (0, ui_1.termWidth)());
    const headline = hidden > 0
        ? `${hidden} critical/high finding${hidden === 1 ? ' is' : 's are'} hidden`
        : 'Some critical/high detail is hidden';
    return [
        '',
        `${ui_1.c.warning(ui_1.sym.warn)} ${ui_1.c.bold(headline)}`,
        `  ${ui_1.c.muted(why)}`,
        ...(0, ui_1.nextSteps)(fits ? steps : steps.map(([command]) => command), '').split('\n').slice(1),
    ].join('\n');
}
/** Findings for a person: severity, title, and where it was found. */
function findingsList(findings, detail = false) {
    /* The expanded form is the report's own three questions, rendered by the same
       helper `protection findings` uses - a finding read here and the same finding
       read there must not look like two different findings. */
    if (detail) {
        return ['', (0, ui_1.section)('Findings', { count: findings.length }), '', ...(0, findings_1.findingList)(findings, { detail: true })].join('\n');
    }
    return legacyFindingsList(findings);
}
function legacyFindingsList(findings) {
    const order = { critical: 0, high: 1, medium: 2, low: 3 };
    // One rule for every list in the CLI - see core/findings.
    const sorted = (0, findings_1.sortBySeverity)(findings);
    const labelWidth = (0, ui_1.width)(severityLabel('critical'));
    const indent = ' '.repeat(2 + labelWidth + 2);
    const textWidth = Math.max(20, (0, ui_1.termWidth)() - indent.length);
    const lines = ['', (0, ui_1.section)('Findings', { count: findings.length }), ''];
    for (const f of sorted) {
        // A redacted entry carries severity and nothing else - say which it is
        // rather than rendering a blank title as if the data were missing.
        if (f?.redacted === true) {
            lines.push(`  ${severityLabel(f?.severity)}  ${ui_1.c.faint('detail hidden - how to unlock it is below')}`);
            continue;
        }
        const name = String(f?.title ?? f?.name ?? f?.check_id ?? 'untitled finding');
        lines.push(`  ${severityLabel(f?.severity)}  ${(0, ui_1.truncate)(name, textWidth)}`);
        const where = f?.url ?? f?.location ?? f?.endpoint ?? f?.path;
        const cvss = Number(f?.cvss);
        const meta = [where ? String(where) : null, f?.category ? String(f.category) : null, cvss > 0 ? `CVSS ${cvss.toFixed(1)}` : null]
            .filter(Boolean)
            .join(' · ');
        if (meta)
            lines.push(`${indent}${ui_1.c.muted((0, ui_1.truncate)(meta, textWidth))}`);
    }
    return lines.join('\n');
}
function parseScanId(raw) {
    const n = Number(raw);
    if (!Number.isInteger(n) || n <= 0) {
        throw (0, errors_1.localError)('INVALID_SCAN_ID', `Scan id must be a positive integer, got "${raw}"`, errors_1.ExitCode.Usage);
    }
    return n;
}
/**
 * Attach the buy-tokens link to a 402.
 *
 * The generic mapping already says "open buy-tokens"; this adds the resolved URL
 * so the caller does not need a second command to get it.
 */
function enrichPaymentError(err, ctx) {
    if (err.code !== 'INSUFFICIENT_TOKENS')
        return err;
    return new errors_1.HackerMeError({
        code: err.code,
        message: err.message,
        status: err.status,
        exitCode: err.exitCode,
        next: err.next,
        details: { ...err.details, buy_tokens_url: (0, weblinks_1.buildWebUrl)(ctx.webUrl, 'buy-tokens') },
    });
}
/**
 * A spinner for one request, cleared without a trace either way. Used inside a
 * withStepUp attempt, never around the whole call, so it is always gone before
 * a step-up prompt is drawn.
 */
async function whileLoading(message, work) {
    const s = (0, ui_1.spinner)(message);
    try {
        return await work();
    }
    finally {
        s.stop();
    }
}
/**
 * The live status line for `scan watch`, sized to never wrap (a wrapped line
 * cannot be redrawn in place):
 *
 *   Scan 1045  ● running  ██████████░░░░░░░░░░ 48%  2m 53s of ~6 min
 *
 * The bar is measured against the tier's TYPICAL duration, not real progress -
 * the API reports none - so it says "of ~6 min" beside it, and gives up the bar
 * entirely once a scan runs past the estimate rather than sitting at 99%.
 */
function liveLine(scanId, scan, elapsedMs) {
    const status = String(scan.status ?? 'unknown');
    const head = `${ui_1.c.bold(`Scan ${scanId}`)}  ${(0, ui_1.statusText)(status)}`;
    const elapsed = (0, ui_1.duration)(elapsedMs);
    const type = String(scan.scan_type ?? '');
    const typicalMs = (0, scan_types_1.isScanType)(type) ? scan_types_1.SCAN_TYPE_TYPICAL_SECONDS[type] * 1000 : 0;
    const room = (0, ui_1.termWidth)() - 4; // spinner glyph, its space, and a margin
    const fit = (line) => ((0, ui_1.width)(line) > room ? (0, ui_1.truncate)(line, room) : line);
    if (status !== 'running' || !typicalMs) {
        const tail = status === 'queued' || status === 'pending'
            ? ui_1.c.muted(`waiting for a scanner · ${elapsed}`)
            : ui_1.c.muted(elapsed);
        return fit(`${head}  ${tail}`);
    }
    const ratio = elapsedMs / typicalMs;
    if (ratio >= 1) {
        return fit(`${head}  ${ui_1.c.muted(`${elapsed} · longer than the usual ${(0, scan_types_1.typicalDuration)(type)}, still going`)}`);
    }
    const tail = ui_1.c.muted(`${elapsed} of ${(0, scan_types_1.typicalDuration)(type)}`);
    const fixed = (0, ui_1.width)(head) + 2 + 5 + 2 + (0, ui_1.width)(tail); // bar's " NN%" is at most 5
    const barWidth = Math.min(24, room - fixed);
    if (barWidth < 8)
        return fit(`${head}  ${tail}`);
    return `${head}  ${(0, ui_1.progressBar)(ratio, barWidth)}  ${tail}`;
}
/** Milliseconds this scan has been going, from its own start time when that is believable. */
function scanElapsedMs(scan, watchStarted) {
    const started = Date.parse(scan?.started_at ?? '');
    const now = Date.now();
    // A clock skewed into the future, or a start time from another day, would
    // make the bar lie; the watch's own start is a safe floor.
    if (Number.isFinite(started) && started <= now && now - started < 86_400_000)
        return now - started;
    return now - watchStarted;
}
/**
 * Poll until the scan reaches a terminal state.
 *
 * Polling rather than the SSE stream: the stream is a POST that stays open
 * indefinitely, which is a poor fit for a command that must exit, and a dropped
 * connection would need reconnect logic to avoid silently hanging forever. A
 * poll is boring, survives restarts, and cannot wedge.
 *
 * At an interactive terminal progress is one line redrawn in place, with a
 * settled line left behind at each change of state. Anywhere else (a pipe, a
 * CI log, NO_COLOR) it is one plain line per change of status, as it always was.
 */
async function watchScan(ctx, token, scanId, opts) {
    const started = Date.now();
    const interval = Math.max(2000, opts.intervalMs || 10_000);
    const timeout = Math.max(interval, opts.timeoutMs || 1_800_000);
    let lastStatus = '';
    const live = !ctx.json && !ctx.quiet && !!process.stderr.isTTY && colourOn();
    let spin = null;
    let ticker;
    let interruptBound = false;
    let current = null;
    let statusSince = started;
    const startLive = () => {
        spin = (0, ui_1.spinner)(liveLine(scanId, current, scanElapsedMs(current, started)));
        ticker = setInterval(() => spin?.text(liveLine(scanId, current, scanElapsedMs(current, started))), 1000);
        ticker.unref();
        if (!interruptBound) {
            process.on('SIGINT', onInterrupt);
            interruptBound = true;
        }
    };
    const stopLive = () => {
        if (ticker)
            clearInterval(ticker);
        ticker = undefined;
        spin?.stop();
        spin = null;
        // Unbound whenever the line is down, so a step-up prompt owns Ctrl+C.
        if (interruptBound) {
            process.removeListener('SIGINT', onInterrupt);
            interruptBound = false;
        }
    };
    // Ctrl+C would otherwise kill the process mid-redraw with the cursor hidden,
    // and leave the user unsure whether the scan was cancelled too. It was not.
    const onInterrupt = () => {
        stopLive();
        process.stderr.write(`${ui_1.c.muted(`${ui_1.sym.info} Stopped watching. Scan ${scanId} keeps running -`)} ${ui_1.c.brand(`hackerme scan watch ${scanId}`)}\n`);
        process.exit(130);
    };
    try {
        for (;;) {
            // The grant is stored and reused, but it lasts minutes and a watch can
            // last half an hour, so ANY poll may need a step-up. The live line is
            // taken down before withStepUp prompts - the attempt drops it on the
            // error that triggers the prompt - and comes back on the next poll.
            const res = await (0, step_up_1.withStepUp)(ctx, token, (stepUpToken) => ctx.client.request({ path: `/api/scans/${scanId}`, token, stepUpToken }).catch((e) => {
                if (e?.code === 'SENSITIVE_SCOPE_REQUIRED')
                    stopLive();
                throw e;
            }), { scope: `view_report:${scanId}` });
            const scan = res.scan ?? {};
            const status = String(scan.status ?? 'unknown');
            current = scan;
            if (status !== lastStatus) {
                if (live) {
                    // Leave one settled line behind for the state just left, then redraw.
                    if (spin && lastStatus) {
                        const was = lastStatus === 'queued' || lastStatus === 'pending' ? 'Queued' : `${lastStatus[0].toUpperCase()}${lastStatus.slice(1)}`;
                        spin.succeed(`${was} ${ui_1.c.muted(`for ${(0, ui_1.duration)(Date.now() - statusSince)}`)}`);
                        spin = null;
                    }
                    stopLive();
                    statusSince = Date.now();
                    if (!(0, scan_types_1.isTerminal)(status))
                        startLive();
                }
                else {
                    // Progress goes to stderr so --json stdout stays a single object.
                    (0, output_1.info)(`${ui_1.c.muted(new Date().toISOString().slice(11, 19))} ${(0, ui_1.statusText)(status)}`);
                }
                lastStatus = status;
            }
            else if (live && !(0, scan_types_1.isTerminal)(status)) {
                if (spin)
                    spin.text(liveLine(scanId, scan, scanElapsedMs(scan, started)));
                else
                    startLive(); // back after a step-up prompt
            }
            if ((0, scan_types_1.isTerminal)(status))
                return { scan, timedOut: false, elapsedMs: Date.now() - started };
            if (Date.now() - started + interval > timeout) {
                return { scan, timedOut: true, elapsedMs: Date.now() - started };
            }
            await sleep(interval);
        }
    }
    finally {
        stopLive();
    }
}
function reportFinal(ctx, result) {
    const s = result.scan ?? {};
    const status = String(s.status ?? 'unknown');
    const findings = normalizeFindings(s);
    if (result.timedOut) {
        throw (0, errors_1.localError)('WATCH_TIMEOUT', `Scan ${s.id ?? ''} is still ${status} after ${Math.round(result.elapsedMs / 1000)}s.`, 
        // Not a failure of the scan - it is still running. A distinct code lets a
        // caller tell "gave up waiting" from "the scan failed".
        errors_1.ExitCode.Unexpected, [`hackerme scan watch ${s.id}`], { scan_id: s.id, status, elapsed_seconds: Math.round(result.elapsedMs / 1000) });
    }
    const payload = {
        ...stripFindings(s),
        findings_count: findings.length,
        elapsed_seconds: Math.round(result.elapsedMs / 1000),
        report_url: s.id ? `${(0, weblinks_1.buildWebUrl)(ctx.webUrl, 'reports')}/${s.id}` : null,
    };
    if (status === 'failed') {
        throw (0, errors_1.localError)('SCAN_FAILED', `Scan ${s.id ?? ''} failed${s.fail_reason ? `: ${s.fail_reason}` : ''}.`, errors_1.ExitCode.Unexpected, [], payload);
    }
    (0, output_1.ok)(payload, () => {
        const steps = [];
        if (findings.length)
            steps.push([`hackerme scan get ${s.id} --findings`, 'list every finding']);
        else if (status === 'cancelled')
            steps.push([`hackerme scan create --target ${s.target_url || "<url>"}`, 'run it again']);
        (0, ui_1.print)('', ...scanSummary(s, findings, { id: Number(s.id), reportUrl: payload.report_url, elapsedMs: result.elapsedMs }), lockNotice(s, findings), steps.length > 0 && `\n${(0, ui_1.nextSteps)(steps)}`);
    });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Findings arrive under different keys depending on cleanup state. */
function normalizeFindings(s) {
    for (const key of ['findings', 'findings_json', 'cleaned_findings_json']) {
        const v = s?.[key];
        if (Array.isArray(v))
            return v;
        if (typeof v === 'string') {
            try {
                const p = JSON.parse(v);
                if (Array.isArray(p))
                    return p;
                if (Array.isArray(p?.findings))
                    return p.findings;
            }
            catch { /* not JSON - fall through */ }
        }
    }
    return [];
}
/** The summary without the findings blob, which can be megabytes. */
function stripFindings(s) {
    const out = {};
    for (const [k, v] of Object.entries(s ?? {})) {
        if (k === 'findings' || k.endsWith('findings_json'))
            continue;
        out[k] = v;
    }
    return out;
}
//# sourceMappingURL=scan.js.map