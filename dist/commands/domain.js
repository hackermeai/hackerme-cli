"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCloudflareToken = resolveCloudflareToken;
exports.registerDomain = registerDomain;
exports.subdomainHosts = subdomainHosts;
const context_1 = require("../core/context");
const weblinks_1 = require("../core/weblinks");
const errors_1 = require("../core/errors");
const output_1 = require("../core/output");
const prompt_1 = require("../core/prompt");
const ui_1 = require("../core/ui");
/**
 * The Cloudflare token for `domain verify`, or null for the plain check. Never an
 * argument: --cloudflare reads $CLOUDFLARE_API_TOKEN, --cloudflare-token-stdin reads stdin.
 */
async function resolveCloudflareToken(flags, env = process.env) {
    if (flags.cloudflareTokenStdin) {
        const value = (await (0, prompt_1.readStdin)()).trim();
        if (!value)
            throw (0, errors_1.localError)('EMPTY_SECRET', 'Read an empty Cloudflare token from stdin.', errors_1.ExitCode.Usage);
        return value;
    }
    if (flags.cloudflare) {
        const value = (env.CLOUDFLARE_API_TOKEN || '').trim();
        if (!value) {
            throw (0, errors_1.localError)('CLOUDFLARE_TOKEN_MISSING', '--cloudflare reads the token from $CLOUDFLARE_API_TOKEN, which is not set.', errors_1.ExitCode.Usage, ['printf %s "$TOKEN" | hackerme domain verify <id> --cloudflare-token-stdin']);
        }
        return value;
    }
    return null;
}
function registerDomain(program) {
    const domain = program
        .command('domain')
        .description('Add and verify domains you own (unlocks high/critical detail)');
    /* ── list ──────────────────────────────────────────────────────────────── */
    domain
        .command('list')
        .description('List your domains and their verification state')
        .action(async (_flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const res = await quietly('Loading domains', () => ctx.client.request({
            path: '/api/domains',
            ...(0, context_1.credHeaders)(cred),
        }));
        const domains = res.domains ?? [];
        (0, output_1.ok)({ domains, total: domains.length, verified: domains.filter((d) => !!d.verified).length }, () => {
            if (!domains.length) {
                (0, ui_1.print)((0, ui_1.title)('Domains', { meta: ui_1.c.muted('none yet') }), `  ${ui_1.c.muted('Prove you own a domain to see high and critical finding detail for it.')}`, '', (0, ui_1.nextSteps)([['hackerme domain add example.com', 'get the DNS record to create']]));
                return;
            }
            const verifiedCount = domains.filter((d) => !!d.verified).length;
            const pending = domains.filter((d) => !d.verified);
            (0, ui_1.print)((0, ui_1.title)('Domains', { meta: ui_1.c.muted(`${verifiedCount} of ${domains.length} verified`) }), '', (0, ui_1.table)(domains, [
                { header: 'ID', value: (d) => ui_1.c.brand(String(d.id)), align: 'right' },
                { header: 'Domain', value: (d) => d.domain, shrink: true, minWidth: 16 },
                {
                    header: 'Ownership',
                    value: (d) => d.verified
                        ? `${(0, ui_1.pill)('verified', 'success')}${d.verification_method ? ui_1.c.muted(` via ${d.verification_method}`) : ''}`
                        : (0, ui_1.pill)('unverified', 'warning'),
                },
                { header: 'Added', value: (d) => (d.created_at ? (0, ui_1.relativeTime)(String(d.created_at)) : (0, ui_1.none)('unknown')) },
            ]), pending.length > 0 && '', pending.length > 0 &&
                `  ${ui_1.c.warning(ui_1.sym.warn)} ${ui_1.c.muted(`${pending.length === 1 ? '1 domain is' : `${pending.length} domains are`} unverified: high and critical finding detail stays hidden there.`)}`, '', (0, ui_1.nextSteps)(pending.length
                ? [[`hackerme domain verify ${pending[0].id}`, 'check its DNS record'], ['hackerme domain add <domain>', 'add another']]
                : [['hackerme domain add <domain>', 'add another']]));
        });
    });
    /* ── add ───────────────────────────────────────────────────────────────── */
    domain
        .command('add')
        .argument('<domain>', 'domain to add, e.g. example.com')
        .description('Add a domain and get the DNS record that proves you own it')
        .action(async (input, _flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const res = await quietly(`Adding ${input}`, () => ctx.client.request({
            method: 'POST',
            path: '/api/domains',
            body: { domain: input },
            ...(0, context_1.credHeaders)(cred),
        }));
        (0, output_1.ok)({
            id: res.id,
            domain: res.domain,
            verified: res.verified,
            verification_token: res.verification_token,
            methods: res.methods,
            next: [`hackerme domain verify ${res.id}`],
        }, () => {
            (0, ui_1.success)(`Added ${ui_1.c.bold(res.domain)} ${ui_1.c.muted(`(id ${res.id})`)}`);
            (0, ui_1.print)('', ...renderDnsInstructions(res), '', (0, ui_1.nextSteps)([
                [`hackerme domain verify ${res.id}`, 'once the record is saved'],
            ]));
        });
    });
    /* ── verify ────────────────────────────────────────────────────────────── */
    domain
        .command('verify')
        .argument('<id>', 'domain id from `hackerme domain list`')
        .description('Check whether the DNS record is in place yet')
        .option('--cloudflare', 'add the record through Cloudflare, using the token in $CLOUDFLARE_API_TOKEN')
        .option('--cloudflare-token-stdin', 'add the record through Cloudflare, reading the token from stdin')
        .addHelpText('after', [
        '',
        'DNS changes can take minutes to hours to propagate. A failed check is not',
        'an error in your record - it usually just means "not visible yet".',
        '',
        'Verifying the zone apex covers every subdomain under it.',
        '',
        'DNS on Cloudflare? Create an API token with Zone:Read and DNS:Edit for the',
        'zone and pass it with --cloudflare or --cloudflare-token-stdin: the record is',
        'added for you and checked straight away. The token is used once and never',
        'stored. There is no --cloudflare-token <t> flag, because arguments are',
        'visible to other processes and recorded in shell and agent transcripts.',
    ].join('\n'))
        .action(async (idRaw, flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const id = parseDomainId(idRaw);
        const cfToken = await resolveCloudflareToken(flags);
        const s = (0, ui_1.spinner)(cfToken ? 'Adding the record in Cloudflare and checking it…' : 'Looking up the verification record…');
        let res;
        try {
            res = await ctx.client.request({
                method: 'POST',
                path: cfToken ? `/api/domains/${id}/verify/cloudflare` : `/api/domains/${id}/verify`,
                ...(cfToken ? { body: { api_token: cfToken } } : {}),
                ...(0, context_1.credHeaders)(cred),
            });
        }
        catch (err) {
            s.stop();
            throw err;
        }
        /* The API answers 200 whether or not the check passed - a failed
           verification is a normal outcome, not a server error. So success is
           decided by the `verified` flag, never by the status code. Treating the
           200 as success would report an unverified domain as verified, which is
           precisely the claim this command exists to make truthfully. */
        if (!res.verified) {
            s.warn(`No verification record found for domain ${id} yet`);
            explainNotVerified(res);
            throw (0, errors_1.localError)('DOMAIN_NOT_VERIFIED', res.message || 'The verification record was not found yet.', 
            // Not a failure of the request; the record simply is not visible.
            // A distinct code lets a caller retry rather than give up.
            errors_1.ExitCode.Forbidden, [`hackerme domain verify ${id}`], {
                domain_id: id,
                token: res.token,
                checks: res.checks,
                hint: 'DNS can take minutes to hours to propagate. Re-run this check later.',
            });
        }
        s.succeed(res.message === 'Already verified' ? `Domain ${id} was already verified` : `Domain ${id} verified`);
        (0, output_1.ok)({
            domain_id: id,
            verified: true,
            method: res.method ?? null,
            matched_record: res.matched_record ?? null,
            scope: res.scope ?? null,
            covers: res.covers ?? null,
        }, () => {
            const rows = [];
            if (res.method)
                rows.push(['Method', res.method === 'dns' ? 'DNS TXT record' : res.method === 'file' ? 'verification file' : res.method === 'cloudflare' ? 'Cloudflare (DNS TXT record)' : res.method]);
            if (res.matched_record)
                rows.push(['Matched record', res.matched_record]);
            if (res.covers)
                rows.push(['Covers', res.covers]);
            (0, ui_1.print)(rows.length > 0 && '', rows.length > 0 && (0, ui_1.kv)(rows), '', `  ${ui_1.c.success(ui_1.sym.tick)} High and critical finding detail is now unlocked for this domain,`, `    ${ui_1.c.muted('provided your phone is verified too.')}`, '', (0, ui_1.nextSteps)([['hackerme whoami', 'check phone verification']]));
        });
    });
    /* ── remove ────────────────────────────────────────────────────────────── */
    domain
        .command('remove')
        .argument('<id>', 'domain id')
        .description('Remove a domain')
        .option('-y, --yes', 'skip the confirmation prompt')
        .action(async (idRaw, flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const id = parseDomainId(idRaw);
        if (!flags.yes) {
            if (!(0, prompt_1.isInteractive)()) {
                throw (0, errors_1.localError)('CONFIRMATION_REQUIRED', 'Removing a domain discards its verification — re-adding means proving ownership again. Re-run with --yes.', errors_1.ExitCode.Usage, [`hackerme domain remove ${id} --yes`]);
            }
            if (!(await (0, prompt_1.confirm)(`Remove domain ${id}? Verification will be lost.`, false))) {
                throw (0, errors_1.localError)('CANCELLED', 'Cancelled — nothing was removed.', errors_1.ExitCode.Usage);
            }
        }
        await quietly(`Removing domain ${id}`, () => ctx.client.request({
            method: 'DELETE',
            path: `/api/domains/${id}`,
            ...(0, context_1.credHeaders)(cred),
        }));
        (0, output_1.ok)({ domain_id: id, removed: true }, () => {
            (0, ui_1.success)(`Removed domain ${ui_1.c.bold(String(id))}`);
            (0, output_1.warn)('high/critical detail for it stays hidden until it is verified again.');
        });
    });
    /* ── subdomains ────────────────────────────────────────────────────────── */
    domain
        .command('subdomains')
        .argument('<id>', 'domain id')
        .description('Subdomains discovered for a domain')
        .option('--refresh', 'run discovery again before listing')
        .action(async (idRaw, flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const cred = (0, context_1.requireCredential)(ctx);
        const id = parseDomainId(idRaw);
        if (flags.refresh) {
            // Discovery is slow and rate-limited; it is a separate call so the
            // listing below still works when a refresh is refused.
            const s = (0, ui_1.spinner)('Starting subdomain discovery…');
            await ctx.client
                .request({ method: 'POST', path: `/api/domains/${id}/subdomains/refresh`, token: cred.token })
                .then(() => s.succeed('Discovery started - new hosts appear as it finds them'))
                .catch((e) => {
                s.warn(`Refresh not started: ${e?.message ?? e}`);
            });
        }
        const res = await quietly('Loading subdomains', () => ctx.client.request({
            path: `/api/domains/${id}/subdomains`,
            ...(0, context_1.credHeaders)(cred),
        }));
        const rows = subdomainHosts(res);
        const running = String(res?.state ?? res?.full?.status ?? '') === 'running';
        const lastChecked = res?.full?.last_checked_at ?? res?.quick?.last_checked_at ?? null;
        (0, output_1.ok)({
            domain_id: id,
            domain: res?.domain ?? null,
            root: res?.root ?? null,
            state: res?.state ?? null,
            last_checked_at: lastChecked,
            subdomains: rows,
            count: rows.length,
        }, () => {
            if (!rows.length) {
                /* "none discovered yet" and "discovery is still running" are
                   different answers, and only one of them means the domain has no
                   subdomains. Saying the first while a scan is in flight reads as a
                   clean result. */
                (0, ui_1.print)((0, ui_1.title)(`Subdomains of domain ${id}`, {
                    meta: running ? ui_1.c.muted('discovery running') : ui_1.c.muted('none discovered yet'),
                }), running ? `  ${ui_1.c.muted('Discovery is running now. Re-run this in a minute to see what it finds.')}` : '', '', (0, ui_1.nextSteps)([[`hackerme domain subdomains ${id}${running ? '' : ' --refresh'}`, running ? 'check again' : 'run discovery']]));
                return;
            }
            const live = rows.filter((h) => h.active).length;
            (0, ui_1.print)((0, ui_1.title)(`Subdomains of domain ${id}`, {
                meta: ui_1.c.muted(`${rows.length} found${live ? ` · ${live} responding` : ''}`),
                subtitle: lastChecked ? `Last discovery ${(0, ui_1.relativeTime)(String(lastChecked))}` : undefined,
            }), '', (0, ui_1.table)(rows, [
                { header: 'Host', value: (h) => h.host, shrink: true, minWidth: 20 },
                { header: 'Status', value: (h) => httpStatusText(h.http_status, h.active) },
                { header: 'IP', value: (h) => (h.ip ? ui_1.c.muted(h.ip) : (0, ui_1.none)('unknown')) },
                { header: 'Title', value: (h) => (h.title ? ui_1.c.muted(h.title) : ''), shrink: true, minWidth: 10 },
            ]), '', (0, ui_1.nextSteps)([
                [`hackerme domain subdomains ${id} --refresh`, 'discover again'],
                ['hackerme scan create --target <host>', 'scan one of them'],
            ]));
        });
    });
    /* ── open ──────────────────────────────────────────────────────────────── */
    domain
        .command('web')
        .description('Open the domains page in the web app')
        .action(async (_flags, cmd) => {
        const ctx = (0, context_1.buildContext)(cmd.optsWithGlobals());
        const url = (0, weblinks_1.buildWebUrl)(ctx.webUrl, 'domains');
        (0, output_1.ok)({ url }, () => {
            (0, ui_1.print)((0, weblinks_1.renderHandoff)({ heading: 'Domains in the web app', url, launched: false }));
        });
    });
}
function parseDomainId(raw) {
    const n = Number(raw);
    if (!Number.isInteger(n) || n <= 0) {
        throw (0, errors_1.localError)('INVALID_DOMAIN_ID', `Domain id must be a positive integer, got "${raw}". Use \`hackerme domain list\` to find it.`, errors_1.ExitCode.Usage, ['hackerme domain list']);
    }
    return n;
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
/**
 * The DNS instructions, built around the one record most people want.
 *
 * The zone-apex record is the hero: one TXT record proves the whole zone, so a
 * user with five subdomains verifies once instead of five times. The narrower
 * records stay listed for anyone who cannot or should not touch the apex.
 */
function renderDnsInstructions(res) {
    const dns = res.methods?.dns;
    const file = res.methods?.file;
    const out = [];
    const options = dns?.options ?? [];
    // An apex domain gets an exact and a zone option with the same name - they are
    // one record, and printing both reads as "create two".
    const seen = new Set();
    const unique = [...options].reverse().filter((o) => {
        const key = `${o.enter_in_panel}|${o.zone}`;
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    }).reverse();
    const hero = unique.find((o) => o.scope === 'zone') ?? unique[0];
    const others = unique.filter((o) => o !== hero);
    if (dns && hero) {
        out.push((0, ui_1.title)(`Prove you own ${res.domain}`, {
            subtitle: `Create this DNS TXT record at your DNS provider, in the ${hero.zone} zone.`,
        }));
        out.push('');
        const rows = [
            ['Type', ui_1.c.bold(dns.type)],
            ['Name', ui_1.c.bold(hero.enter_in_panel)],
            ['Value', ui_1.c.accent(ui_1.c.bold(dns.value))],
        ];
        const labelWidth = Math.max(...rows.map(([k]) => k.length));
        out.push((0, ui_1.box)(rows.map(([k, v]) => `${ui_1.c.muted(k.padEnd(labelWidth))}   ${v}`), { title: 'TXT record', tone: 'brand', padding: 2 }));
        out.push(`  ${ui_1.c.muted(`Covers ${hero.covers}.`)}`);
        // The most common failure: typing the full name into a panel that appends
        // the zone itself, creating _hackerme-verify.example.com.example.com.
        out.push(`  ${ui_1.c.muted(`Enter the Name as shown: most panels append .${hero.zone} for you.`)}`);
        if (others.length) {
            out.push('', (0, ui_1.section)('Or, a record for this host only'));
            out.push((0, ui_1.table)(others, [
                { header: 'Name', value: (o) => o.enter_in_panel },
                { header: 'Covers', value: (o) => ui_1.c.muted(o.covers), shrink: true },
            ]));
        }
    }
    if (file) {
        out.push('', (0, ui_1.section)('Or, upload a file instead'));
        out.push((0, ui_1.kv)([
            ['URL', (0, ui_1.link)(`https://${res.domain}${file.path}`)],
            ['Content', ui_1.c.accent(file.content)],
            ['Covers', ui_1.c.muted(file.covers)],
        ]));
    }
    return out;
}
/**
 * What a failed check means, on stderr ahead of the error itself.
 *
 * The usual cause is DNS propagation, not a wrong record, so this leads with
 * that and shows exactly what was looked for - enough to spot a typo without
 * making the user go and find the original instructions.
 */
function explainNotVerified(res) {
    const checks = (res.checks ?? {});
    const lines = [
        `  ${ui_1.c.muted('DNS changes can take a few minutes, occasionally a few hours, to become')}`,
        `  ${ui_1.c.muted('visible. If you only just created the record, that is most likely all this is.')}`,
    ];
    const looked = [];
    if (res.token)
        looked.push(['Value', ui_1.c.accent(res.token)]);
    for (const d of checks.dns ?? []) {
        // `record` reads "<name> TXT <value>"; the value is already shown once above.
        const name = String(d?.record ?? '').split(' TXT ')[0];
        if (name)
            looked.push(['TXT', `${name}${d.covers ? ui_1.c.muted(`  (${d.covers})`) : ''}`]);
    }
    if (typeof checks.file === 'string')
        looked.push(['File', checks.file]);
    if (looked.length)
        lines.push('', `  ${ui_1.c.bold('Looked for')}`, (0, ui_1.kv)(looked, { indent: 4 }));
    const o = (0, output_1.outputOptions)();
    if (!o.json && !o.quiet)
        process.stderr.write(`${lines.join('\n')}\n`);
}
function subdomainHosts(res) {
    const raw = Array.isArray(res)
        ? res
        : [
            ...(Array.isArray(res?.full?.hosts) ? res.full.hosts : []),
            ...(Array.isArray(res?.quick?.hosts) ? res.quick.hosts : []),
            ...(Array.isArray(res?.hosts) ? res.hosts : []),
            ...(Array.isArray(res?.subdomains) ? res.subdomains : []),
            ...(Array.isArray(res?.items) ? res.items : []),
        ];
    const byHost = new Map();
    for (const r of raw) {
        const host = String(typeof r === 'string' ? r : (r?.host ?? r?.subdomain ?? r?.name ?? '')).trim();
        if (!host)
            continue;
        const next = {
            host,
            url: typeof r === 'object' ? String(r?.url ?? '') : '',
            ip: typeof r === 'object' && r?.ip ? String(r.ip) : null,
            http_status: typeof r === 'object' ? Number(r?.http_status ?? 0) || 0 : 0,
            title: typeof r === 'object' ? String(r?.title ?? '') : '',
            tech: typeof r === 'object' && Array.isArray(r?.tech) ? r.tech.map(String) : [],
            active: typeof r === 'object' ? !!(r?.active ?? r?.reachable) : false,
        };
        // The same host can appear in both blocks; keep whichever entry knows more.
        const seen = byHost.get(host);
        byHost.set(host, seen ? { ...seen, ...next, active: seen.active || next.active } : next);
    }
    return [...byHost.values()].sort((a, b) => Number(b.active) - Number(a.active) || a.host.localeCompare(b.host));
}
/** `200` in green, `404` muted, `no response` where nothing answered. */
function httpStatusText(status, active) {
    if (!status)
        return active ? (0, ui_1.pill)('up', 'success') : ui_1.c.muted('no response');
    const tone = status < 300 ? 'success' : status < 400 ? 'info' : status < 500 ? 'warning' : 'danger';
    return `${tone === 'success' ? ui_1.c.success(String(status)) : tone === 'info' ? ui_1.c.info(String(status)) : tone === 'warning' ? ui_1.c.warning(String(status)) : ui_1.c.danger(String(status))}`;
}
//# sourceMappingURL=domain.js.map