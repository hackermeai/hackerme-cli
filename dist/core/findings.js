"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.severityRank = severityRank;
exports.sortBySeverity = sortBySeverity;
exports.findingTitle = findingTitle;
exports.findingLine = findingLine;
exports.findingDetail = findingDetail;
exports.findingList = findingList;
exports.hasDetail = hasDetail;
const ui_1 = require("./ui");
/*
 * SEVERITY ORDER, EVERYWHERE.
 *
 * Every list of findings this CLI prints is sorted here, so the worst thing is
 * always the first thing - whatever command produced the list, and whatever
 * order the API happened to return. A reader who learns the top line matters
 * must be able to rely on that in every view.
 *
 * Fixed findings sink below open ones of the same severity: they are history,
 * not something to act on. Ties keep the API's own order, which is stable.
 */
const SEVERITY_RANK = {
    critical: 0, high: 1, medium: 2, moderate: 2, low: 3, info: 4, informational: 4,
};
function severityRank(f) {
    return SEVERITY_RANK[String(f?.severity ?? '').toLowerCase()] ?? 5;
}
/** A copy of `findings`, worst first. Never sorts in place - the caller's array
 *  may be the payload that `--json` is about to print. */
function sortBySeverity(findings) {
    return findings
        .map((f, i) => ({ f, i }))
        .sort((a, b) => severityRank(a.f) - severityRank(b.f)
        || Number(a.f?.fixed === true) - Number(b.f?.fixed === true)
        || a.i - b.i)
        .map(({ f }) => f);
}
function findingTitle(f) {
    return String(f.name ?? f.title ?? f.check_id ?? 'untitled finding');
}
/** The compact one-liner: badge, name, and the CVSS where there is one. */
function findingLine(f) {
    if (f.redacted === true) {
        return `  ${(0, ui_1.severityBadge)(f.severity)} ${ui_1.c.muted('detail hidden - verify your phone and prove you own this domain')}`;
    }
    const cvss = f.cvss != null && Number(f.cvss) > 0 ? `  ${ui_1.c.muted(`CVSS ${f.cvss}`)}` : '';
    const fixed = f.fixed === true ? `  ${ui_1.c.success('fixed')}` : '';
    return `  ${(0, ui_1.severityBadge)(f.severity)} ${findingTitle(f)}${cvss}${fixed}`;
}
/**
 * The expanded finding. Sections are omitted rather than shown empty: a
 * "How to fix it" heading over nothing tells the reader the finding is
 * incomplete when it is the section that is.
 */
function findingDetail(f) {
    const out = [findingLine(f)];
    if (f.redacted === true)
        return out;
    const body = Math.max(40, Math.min((0, ui_1.termWidth)(100) - 6, 92));
    const para = (label, text) => {
        out.push('', `    ${ui_1.c.bold(label)}`);
        for (const line of (0, ui_1.wrap)(text, body))
            out.push(`      ${ui_1.c.muted(line)}`);
    };
    if (f.description)
        para('What is this?', String(f.description));
    if (f.url || f.evidence) {
        out.push('', `    ${ui_1.c.bold('Where we found it')}`);
        // Never wrapped, never truncated - this is the line people copy.
        if (f.url)
            out.push(`      ${ui_1.c.brand(String(f.url))}`);
        if (f.evidence) {
            out.push(`      ${ui_1.c.faint('Evidence')}`);
            for (const line of (0, ui_1.wrap)(String(f.evidence), body - 2))
                out.push(`        ${ui_1.c.muted(line)}`);
        }
    }
    if (f.remediation)
        para('How to fix it', String(f.remediation));
    if (f.business_impact)
        para('Why it matters', String(f.business_impact));
    // CVSS is already on the title line; repeating it under every finding is
    // noise. Only the taxonomy that is not shown above goes here.
    const meta = [f.cwe, f.owasp].filter(Boolean).map(String);
    if (meta.length)
        out.push('', `    ${ui_1.c.faint(meta.join('  ·  '))}`);
    return out;
}
/**
 * A list of findings: expanded, or one line each.
 *
 * Expanded output is long by nature, so the caller decides - and a list of forty
 * findings printed in full is exactly what a reader piping into `less` wants,
 * while the same list on screen is not.
 */
function findingList(findings, opts = {}) {
    if (!findings.length)
        return [];
    const sorted = sortBySeverity(findings);
    if (!opts.detail)
        return sorted.map(findingLine);
    const out = [];
    sorted.forEach((f, i) => {
        if (i)
            out.push('', `  ${ui_1.c.faint(ui_1.sym.line.repeat(Math.max(10, Math.min((0, ui_1.termWidth)(100) - 4, 72))))}`);
        out.push(...findingDetail(f));
    });
    return out;
}
/** True when any finding carries something worth expanding. */
function hasDetail(findings) {
    return findings.some((f) => f.description || f.evidence || f.remediation || f.business_impact);
}
// Referenced for the ASCII/Unicode rule; keeps the import honest.
void ui_1.width;
//# sourceMappingURL=findings.js.map