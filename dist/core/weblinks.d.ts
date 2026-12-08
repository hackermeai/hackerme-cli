/** Site origins per known environment, matching config.KNOWN_ENVIRONMENTS. */
export declare const KNOWN_WEB_URLS: Record<string, string>;
export interface WebTarget {
    /** Path under the site origin, already /app-prefixed. */
    path: string;
    /** What the user will find there. */
    description: string;
    /** Accepts `--domain`. */
    takesDomain?: boolean;
    /** Heading `hackerme open` lists the page under. Display only. */
    group?: string;
}
/**
 * The link registry.
 *
 * Paths are taken from the SPA's own route table rather than invented, so a
 * renamed route is a one-line change here and not a silently dead link.
 */
export declare const WEB_TARGETS: Record<string, WebTarget>;
export declare function targetNames(): string[];
/**
 * Build the URL for a target.
 *
 * `domain` is carried as `?domain=` on the protection page, where it opens the
 * builder already pointed at that site - the difference between "go and find the
 * right page" and one click.
 */
export declare function buildWebUrl(webUrl: string, target: string, opts?: {
    domain?: string;
}): string;
/**
 * Link to ONE watched site inside a plan.
 *
 * The SPA gives every watched site its own addressable page
 * (/app/autopilot/:planId/:targetId), which is what makes "here is the thing
 * that changed" a link someone can open, bookmark or forward - rather than
 * "go to Autopilot and find it".
 */
export declare function buildAutopilotSiteUrl(webUrl: string, planId: number, targetId: number): string;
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
export declare function renderHandoff(opts: {
    heading: string;
    /** One line on why this is a browser step. */
    why?: string;
    url: string;
    launched: boolean;
    /** Rows shown above the link, e.g. an estimated price. */
    details?: Array<[string, string]>;
    /** What has NOT happened yet. Rendered as a reassurance, not a warning. One entry per line. */
    reassurance?: string | string[];
    /** The command as typed, so the --launch hint is copyable. */
    command?: string;
    /** Further suggestions after the --launch hint. */
    steps?: Array<[string, string]>;
}): string;
/**
 * Best-effort guess at the site origin from the API origin, for a profile
 * configured before `webUrl` existed.
 *
 * Only a fallback: `hackerme init` records the site URL explicitly. The guess is
 * deliberately conservative - strip a :3000-style API port, because nginx serves
 * the SPA on the default port of the same host.
 */
export declare function inferWebUrl(apiUrl: string): string;
