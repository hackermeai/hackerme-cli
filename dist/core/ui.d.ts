export declare const c: {
    bold: (s: string) => string;
    dim: (s: string) => string;
    italic: (s: string) => string;
    underline: (s: string) => string;
    /** Brand blue, lifted for dark backgrounds. Commands, links, identifiers. */
    brand: (s: string) => string;
    /** Brand orange. The one thing on screen we want the eye to land on. */
    accent: (s: string) => string;
    success: (s: string) => string;
    warning: (s: string) => string;
    danger: (s: string) => string;
    info: (s: string) => string;
    /** Secondary text: labels, timestamps, explanations. */
    muted: (s: string) => string;
    /** Tertiary text: rules, separators, placeholders. */
    faint: (s: string) => string;
};
export type Tone = 'brand' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'muted';
export declare function tone(t: Tone): (s: string) => string;
export declare const sym: {
    tick: string;
    cross: string;
    warn: string;
    info: string;
    dot: string;
    pointer: string;
    arrow: string;
    question: string;
    line: string;
    vline: string;
    corner: string;
    tee: string;
    bar: string;
    barEmpty: string;
    pending: string;
    running: string;
    shield: string;
};
export declare function stripAnsi(s: string): string;
/** Printed width of a string: ANSI codes are zero-width, wide glyphs are two. */
export declare function width(s: string): number;
export declare function padEnd(s: string, w: number): string;
export declare function padStart(s: string, w: number): string;
/** Truncate to a printed width with an ellipsis. Drops colour on the cut string. */
export declare function truncate(s: string, w: number): string;
/** Terminal columns for layout decisions, clamped so a huge window stays readable. */
export declare function termWidth(max?: number): number;
/** A solid pill: ` CRITICAL `. For states that must be scannable in a list. */
export declare function badge(text: string, t: Tone): string;
/** A coloured dot and label: `● running`. Lighter than a badge. */
export declare function pill(text: string, t: Tone): string;
/** A command the user can copy. Brand coloured, with a prompt glyph when shown alone. */
export declare function cmd(command: string): string;
/**
 * A clickable link where the terminal supports OSC 8 hyperlinks, plain text
 * elsewhere. The URL is always printed in full: hiding it behind a label breaks
 * copy/paste in terminals that do not support the escape.
 */
export declare function link(url: string): string;
/** Placeholder for an empty value, so a blank never looks like a rendering bug. */
export declare function none(text?: string): string;
/** yes/no with meaning: `goodWhenTrue` decides which answer is the healthy one. */
export declare function yesNo(value: boolean | undefined, opts?: {
    goodWhenTrue?: boolean;
    yes?: string;
    no?: string;
}): string;
/** A horizontal progress bar: `████████░░░░ 64%`. */
export declare function progressBar(ratio: number, barWidth?: number, t?: Tone): string;
export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export declare function normalizeSeverity(raw: unknown): Severity;
/** `CRITICAL` as a solid badge, padded so a column of them lines up. */
export declare function severityBadge(raw: unknown): string;
/** Severity as coloured text, for inline use. */
export declare function severityText(raw: unknown): string;
/** A 0-100 security score coloured by band. */
export declare function scoreText(score: number | null | undefined): string;
/** A lifecycle state as a coloured dot + label: `● running`. */
export declare function statusText(raw: unknown): string;
/** `3m ago`, `in 2d`, `just now`. Pair with the absolute date where it matters. */
export declare function relativeTime(input: string | number | Date | null | undefined, now?: number): string;
/** `Sep 15, 2026 14:02` in the user's locale-independent short form. */
export declare function shortDate(input: string | number | Date | null | undefined): string;
/** `42s`, `3m 05s`, `1h 12m`. */
export declare function duration(ms: number): string;
/**
 * The title block a command opens with:
 *
 *   ◆ Scan 1042  ● complete
 *     example.com · standard · 6m 12s
 */
export declare function title(text: string, opts?: {
    meta?: string;
    subtitle?: string;
    icon?: string;
}): string;
/** A section label with a trailing rule: `Findings ───────────`. */
export declare function section(label: string, opts?: {
    count?: number;
    ruleWidth?: number;
}): string;
/** Aligned label/value rows. Labels muted, values untouched. Indented two spaces. */
export declare function kv(rows: Array<[string, string] | null | undefined | false>, opts?: {
    indent?: number;
}): string;
export interface Column<T> {
    header: string;
    /** Rendered cell. May contain colour; width is measured without it. */
    value: (row: T) => string;
    align?: 'left' | 'right';
    /** Column may shrink (with an ellipsis) when the terminal is too narrow. */
    shrink?: boolean;
    minWidth?: number;
}
/**
 * A borderless table with a muted header and a faint rule under it.
 * Shrinkable columns give up width first when the terminal is narrow, so the
 * identifiers people copy (ids, statuses) are never the thing truncated.
 */
export declare function table<T>(rows: T[], columns: Array<Column<T>>, opts?: {
    indent?: number;
    gap?: number;
}): string;
/**
 * A rounded box, for the one message on screen that must not be missed:
 * a secret shown once, a DNS record to copy, a blocked action.
 */
export declare function box(lines: string[], opts?: {
    title?: string;
    tone?: Tone;
    padding?: number;
}): string;
/**
 * "What to do next" — the footer most commands end with.
 *
 *   Next
 *   › hackerme scan watch 1042      follow progress
 */
export declare function nextSteps(steps: Array<string | [string, string]>, label?: string): string;
/** Print a result block to stdout. Only call from the human branch of `ok()`. */
export declare function print(...blocks: Array<string | false | null | undefined>): void;
/** `✔ Signed in as you@example.com` on stderr. */
export declare function success(message: string): void;
/** `● Sending a code to +972…` on stderr. */
export declare function step(message: string): void;
/** A muted aside on stderr. */
export declare function note(message: string): void;
export interface Spinner {
    text(message: string): void;
    succeed(message?: string): void;
    fail(message?: string): void;
    warn(message?: string): void;
    /** Clear the line without a final mark, e.g. before a prompt. */
    stop(): void;
}
/**
 * An activity indicator on stderr for anything that makes the user wait.
 *
 * Animates only on an interactive stderr with colour; elsewhere it prints the
 * final line once (so a transcript still shows what happened) and nothing in
 * JSON mode. Always `succeed`/`fail`/`stop` it - including in a finally - or the
 * cursor stays hidden.
 */
export declare function spinner(message: string): Spinner;
/** Run `work` under a spinner; succeed/fail it automatically. */
export declare function withSpinner<T>(message: string, work: (s: Spinner) => Promise<T>, done?: string | ((result: T) => string)): Promise<T>;
/**
 * Greedy word wrap on printed width. A word longer than the line (a URL, a
 * token) gets a line of its own rather than being broken, since a broken URL
 * cannot be copied.
 */
export declare function wrap(text: string, max: number): string[];
