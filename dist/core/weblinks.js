"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WEB_TARGETS = exports.KNOWN_WEB_URLS = void 0;
exports.targetNames = targetNames;
exports.buildWebUrl = buildWebUrl;
exports.buildAutopilotSiteUrl = buildAutopilotSiteUrl;
exports.renderHandoff = renderHandoff;
exports.inferWebUrl = inferWebUrl;
const errors_1 = require("./errors");
const ui_1 = require("./ui");
/*
 * Deep links into the web app.
 *
 * Anything that takes money is deliberately NOT done through this CLI. The user
 * is handed a URL and completes the purchase in their own browser, on a page
 * they can see, under a session they control.
 *
 * That is a security position, not a shortcut. Card details never come near the
 * CLI, the terminal, or an AI agent's context - which keeps the whole product in
 * PCI SAQ A rather than SAQ D, and removes any possibility of an agent being
 * talked into spending someone's money. An agent can propose a purchase; only a
 * human can complete one.
 *
 * The SPA is served under /app (see the nginx `location /app/` block), and its
 * router carries a matching basename, so every path here is /app-prefixed.
 */
/** Site origins per known environment, matching config.KNOWN_ENVIRONMENTS. */
exports.KNOWN_WEB_URLS = {
    production: 'https://hackerme.ai',
    dev: 'https://dev.hackerme.ai',
    // nginx serves the SPA on :80; the API's own port is a different thing.
    local: 'http://localhost',
};
/**
 * The link registry.
 *
 * Paths are taken from the SPA's own route table rather than invented, so a
 * renamed route is a one-line change here and not a silently dead link.
 */
exports.WEB_TARGETS = {
    'buy-tokens': {
        path: '/app/buy-tokens',
        description: 'Buy scan tokens',
        group: 'Billing',
    },
    billing: {
        path: '/app/settings?tab=billing',
        description: 'Billing, invoices and payment methods',
        group: 'Billing',
    },
    plans: {
        path: '/app/plans',
        description: 'Compare and choose a plan',
        group: 'Billing',
    },
    schedules: {
        path: '/app/schedules',
        description: 'Recurring scheduled scans',
        group: 'Monitoring',
    },
    protection: {
        // /app/protection only redirects here; link the real page directly so the
        // user does not pay for a round trip.
        path: '/app/autopilot',
        description: 'Protection plans (Autopilot) - daily monitoring',
        takesDomain: true,
        group: 'Monitoring',
    },
    domains: {
        path: '/app/domains',
        description: 'Add and verify domains you own',
        group: 'Monitoring',
    },
    dashboard: {
        path: '/app/dashboard',
        description: 'Your dashboard',
        group: 'Account',
    },
    reports: {
        path: '/app/reports',
        description: 'Scan reports',
        group: 'Account',
    },
    settings: {
        path: '/app/settings',
        description: 'Account settings',
        group: 'Account',
    },
};
function targetNames() {
    return Object.keys(exports.WEB_TARGETS);
}
/**
 * Build the URL for a target.
 *
 * `domain` is carried as `?domain=` on the protection page, where it opens the
 * builder already pointed at that site - the difference between "go and find the
 * right page" and one click.
 */
function buildWebUrl(webUrl, target, opts = {}) {
    const def = exports.WEB_TARGETS[target];
    if (!def) {
        throw (0, errors_1.localError)('UNKNOWN_TARGET', `Unknown page "${target}". Known pages: ${targetNames().join(', ')}`, errors_1.ExitCode.Usage, [], { target, known: targetNames() });
    }
    if (opts.domain && !def.takesDomain) {
        throw (0, errors_1.localError)('DOMAIN_NOT_SUPPORTED', `The "${target}" page does not take a domain.`, errors_1.ExitCode.Usage);
    }
    const url = new URL(def.path, webUrl.replace(/\/+$/, '') + '/');
    if (opts.domain && def.takesDomain)
        url.searchParams.set('domain', opts.domain);
    return url.toString();
}
/**
 * Link to ONE watched site inside a plan.
 *
 * The SPA gives every watched site its own addressable page
 * (/app/autopilot/:planId/:targetId), which is what makes "here is the thing
 * that changed" a link someone can open, bookmark or forward - rather than
 * "go to Autopilot and find it".
 */
function buildAutopilotSiteUrl(webUrl, planId, targetId) {
    return new URL(`/app/autopilot/${encodeURIComponent(String(planId))}/${encodeURIComponent(String(targetId))}`, webUrl.replace(/\/+$/, '') + '/').toString();
}
/**
 * The human render for every "this happens in your browser" moment: what the
 * page is for, why it is not done here, the link, and what has (not) happened.
 *
 *   ◆ Buy protection for example.com
 *     Paid plans are subscriptions, so checkout happens in your browser.
 *
 *     Continue in your browser
 *     https://hackerme.ai/app/autopilot?domain=example.com
 *
 *     ✔ Nothing has been charged. ...
 *
 * The URL sits alone on its own line, never inside a box, so a triple-click
 * selects exactly the link and nothing else.
 */
function renderHandoff(opts) {
    const lines = [(0, ui_1.title)(opts.heading, { subtitle: opts.why }), ''];
    if (opts.details?.length)
        lines.push((0, ui_1.kv)(opts.details), '');
    lines.push(`  ${ui_1.c.muted(opts.launched ? 'Opened in your browser' : 'Continue in your browser')}`);
    lines.push(`  ${(0, ui_1.link)(opts.url)}`);
    const reassurance = typeof opts.reassurance === 'string' ? [opts.reassurance] : (opts.reassurance ?? []);
    if (reassurance.length) {
        lines.push('', ...reassurance.map((l, i) => (i === 0 ? `  ${ui_1.c.success(ui_1.sym.tick)} ${l}` : `    ${ui_1.c.muted(l)}`)));
    }
    const steps = [
        // A long command keeps its line to itself rather than wrapping at 80 columns.
        ...(!opts.launched && opts.command
            ? [[`${opts.command} --launch`, opts.command.length > 40 ? '' : 'open the link for you']]
            : []),
        ...(opts.steps ?? []),
    ];
    if (steps.length)
        lines.push('', (0, ui_1.nextSteps)(steps));
    return lines.join('\n');
}
/**
 * Best-effort guess at the site origin from the API origin, for a profile
 * configured before `webUrl` existed.
 *
 * Only a fallback: `hackerme init` records the site URL explicitly. The guess is
 * deliberately conservative - strip a :3000-style API port, because nginx serves
 * the SPA on the default port of the same host.
 */
function inferWebUrl(apiUrl) {
    try {
        const u = new URL(apiUrl);
        const host = u.hostname.toLowerCase();
        if (host === 'localhost' || host === '127.0.0.1')
            return `${u.protocol}//${u.hostname}`;
        return `${u.protocol}//${u.host}`;
    }
    catch {
        return exports.KNOWN_WEB_URLS.production;
    }
}
//# sourceMappingURL=weblinks.js.map