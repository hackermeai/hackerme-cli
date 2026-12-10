---
name: hackerme-website-scan
description: Runs an outside-in website security scan with the HackerMe CLI and explains the report. Checks exposed files, misconfigurations, SSL/TLS, security headers and known vulnerabilities on a live site, with nothing to install on the server. Use when the user says "scan my website", "is my site secure", "check my security headers", "check my SSL" or "check my TLS certificate", or asks for a website security scan, website vulnerability scan or security audit of a website. Requires Node.js 20+ and a free HackerMe account.
license: MIT
compatibility: Requires Node.js 20 or newer, npm/npx, network access to hackerme.ai, and a HackerMe account (free plan available, no credit card).
metadata:
  author: AGURA BC LTD
  homepage: https://hackerme.ai
  cli: hackerme (npm)
  version: "0.1.0"
---

# HackerMe website security scan

Use the HackerMe command-line client (\`hackerme\`, npm package \`hackerme\`) to start a security scan of a live website, wait for it to finish, and read the results. HackerMe checks the site from the outside, the way a visitor on the internet would. It does not read the site's source code and installs nothing on the server.

A free HackerMe account is required to scan. The Free plan needs no credit card, covers 1 domain with automatic daily scans, and includes one Dark Web scan on signup.

## Rules for the agent

1. **Confirm the target first.** Before starting a scan of a website that has not come up yet in this conversation, repeat the exact domain back to the user and get a yes.
2. **Never pass \`--authorized-by\`** unless the user explicitly gives you the name to record.
3. **Never handle secrets in the chat.** Do not ask the user to paste a password or API key into the conversation, and never put one in a command argument. The user signs in themselves (see step 2).
4. **Never spend money.** The CLI has no command that charges a card. If a command returns exit code 5 (payment required), give the user the link it prints and stop.
5. **Report only what the CLI returned.** Do not guess findings, scores or severities.

## Step 1. Check the CLI

\`\`\`bash
npx -y hackerme --version
\`\`\`

If this fails, check Node.js: \`node --version\` must be 20 or newer. To install the CLI once instead: \`npm install -g hackerme\`, then use \`hackerme\` in place of \`npx -y hackerme\`.

Set up the profile for the production service (safe to re-run):

\`\`\`bash
npx -y hackerme init --env production --yes
\`\`\`

## Step 2. Make sure the user is signed in

\`\`\`bash
npx -y hackerme status
\`\`\`

- \`logged_in: true\`: go to step 3.
- \`logged_in: false\`, and the user has no account: the user creates one. They can register at https://hackerme.ai in the browser, or run this in their own terminal:

  \`\`\`bash
  hackerme register --email you@example.com --name "Your Name"
  \`\`\`

  The password is asked for at a hidden prompt. Registration sends a verification email, and the link in it must be clicked before the first sign-in.
- \`logged_in: false\`, and the user has an account: the user signs in from their own terminal, where the password prompt is hidden:

  \`\`\`bash
  hackerme login --email you@example.com
  \`\`\`

  If the account uses two-factor sign-in, the CLI asks for the code, or it is finished with \`hackerme login --otp <6-digit-code>\`.

## Step 3. Start the scan

\`\`\`bash
npx -y hackerme scan create --target example.com --type quick --watch
\`\`\`

- Replace \`example.com\` with the confirmed target (a hostname or full URL).
- Always pass \`--type\`. Without it, a non-interactive run silently uses \`standard\`.
- \`--watch\` waits until the scan finishes. If the wait times out (\`WATCH_TIMEOUT\`), the scan is still running: run \`npx -y hackerme scan watch <id>\` again. Do not start a second scan.
- \`scan create\` prints the scan id. Keep it.

Scan tiers (\`npx -y hackerme scan types\` shows what each costs on the account):

| Tier | What it does |
|---|---|
| \`quick\` | Fast surface check: headers, TLS, obvious exposures. Start here. |
| \`standard\` | The default, a broad vulnerability sweep |
| \`deep\` | Thorough crawl and deeper probing |
| \`easm\` | External attack surface: subdomains and exposed assets |
| \`agentic\` | AI-driven exploration |
| \`pentest\` | Full multi-agent pentest |

## Step 4. Read the report

\`\`\`bash
npx -y hackerme scan get <id> --findings
\`\`\`

Add \`--detail\` to expand each finding (what it is, where it is, how to fix it). To save the full report as JSON: \`npx -y hackerme scan get <id> --output report.json\`.

The output includes a security score, the number of findings by severity, and a **Report** link of the form \`https://hackerme.ai/app/reports/<id>\` (field \`report_url\` in JSON). Give this link to the user. It opens the full report in the HackerMe web app, where they are signed in to their account.

When you summarise for the user:

- Lead with the score and the count of findings by severity.
- List the most serious findings first, each with a one-line explanation and the fix if the CLI gave one.
- If a finding shows \`redacted: true\`, its detail is hidden, not clean. High and critical finding detail stays hidden until the phone number is verified and the domain is verified with a DNS TXT record (\`hackerme domain add <domain>\`, then \`hackerme domain verify <id>\`). Offer this as an optional next step; do not present a redacted report as "no issues".
- Some reports with high or critical findings may ask for a fresh SMS confirmation (exit code 4). Tell the user to complete it themselves.

## Step 5. Offer ongoing checks

If the user wants to keep watching the site, the Free plan includes automatic daily scans for 1 domain:

\`\`\`bash
npx -y hackerme protection free --domain example.com
\`\`\`

Only offer this; do not run it without the user's yes.

## Errors and exit codes

When stdout is not a terminal, output is JSON: \`{ "ok": true, "data": ... }\` or \`{ "ok": false, "error": { "code", "message", "next" } }\`. The \`next\` array lists real commands that move forward; follow them.

| Exit code | Meaning | What to do |
|---|---|---|
| 0 | Success | Continue |
| 2 | Usage error | Fix the flags |
| 3 | Not signed in, session expired, or 2FA pending | Step 2 |
| 4 | SMS confirmation needed | User completes it |
| 5 | Payment required | Give the user the printed link, stop |
| 6 | Rate limited | Wait \`details.retry_after_seconds\` |
| 7 | Not found | Check the scan id |
| 8 | Forbidden (unverified email/phone/domain, or blocked scan) | Tell the user what to verify |
| 9 | Network | Check connectivity to hackerme.ai |

## Example

**User:** Is my site secure? It's example.com.

**Agent:** I'll scan example.com with HackerMe. Is that the right site?
**User:** Yes.

\`\`\`bash
npx -y hackerme status
npx -y hackerme scan create --target example.com --type quick --watch
npx -y hackerme scan get <id> --findings
\`\`\`

**Agent (after the scan; example numbers):** Your Quick scan of example.com finished with a score of 72/100 and 4 findings (2 high, 1 medium, 1 low). The high findings are ... Full report: https://hackerme.ai/app/reports/<id>
