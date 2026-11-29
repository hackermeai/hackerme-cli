# HackerMe CLI

<p align="center">
  <img src="assets/logo-wordmark-640x189.png" alt="HackerMe" width="320" />
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/hackerme"><img src="https://img.shields.io/npm/v/hackerme.svg" alt="npm hackerme" /></a>
</p>

**See your website's security findings from the terminal you already use.**

HackerMe CLI is now on [npm](https://www.npmjs.com/package/hackerme). It is a command-line client for the [HackerMe free website security scanner](https://hackerme.ai/). It starts scans, reads the findings and manages monitoring from your terminal, a CI job or an AI agent. It never reads your source code. It does not install a plugin on your site.

The official launch is Tuesday, 1 December 2026. You can already install the package today.

**The scanner is already live.** A quick scan is free up to 3 times a month.

**[Run a free HackerMe security scan](https://hackerme.ai/)** · [Website security guides](https://security.hackerme.ai/)

## What it does

HackerMe checks your live website from the outside — the way a stranger on the internet would see it. The CLI brings those results into your terminal. Need a deeper look at one domain today? Start an [on-demand website vulnerability scan](https://hackerme.ai/manualscan).

Typical findings include:

- Missing or weak security headers (Content-Security-Policy, HSTS, and similar)
- Outdated TLS, or a server version header that should not be public
- Cookies missing flags such as `SameSite`
- Exposed files and paths (for example a browsable `.git` directory)
- Injection and reflected-parameter issues on public pages
- Login pages left open, and whether customer logins for the domain appear in stolen data

The CLI does not install a plugin on your site, and it does not ask for an admin login, FTP password, or a copy of your repository.

## Install

```bash
npm install -g hackerme
```

Or run it once without a global install: `npx hackerme --help`.

Requires Node 20 or newer. The package page is [npmjs.com/package/hackerme](https://www.npmjs.com/package/hackerme).

## First scan

```bash
hackerme init                                       # pick an environment
hackerme login --email you@example.com              # hidden password prompt
hackerme scan create --target example.com --watch   # asks which tier, then waits
hackerme scan get <id> --findings                   # the id `scan create` printed
```

No account yet? `hackerme register` creates one (email verification is required before login). Already have an API key? Pipe it to `hackerme init --api-key-stdin`.

Before your reports are fully useful, verify your domain: `hackerme domain add example.com` gives you a DNS record, and `hackerme domain verify <id>` checks it. High and critical finding detail stays hidden until your phone is verified and you have proven you own the domain.

## Terminal output

```text
◆ Scan 1042  ● complete
  example.com · standard · 6m 00s

  Score      72 / 100
  Findings   4  2 high · 1 medium · 1 low
  Started    Sep 15, 2026 19:12  1d ago
  Report     https://hackerme.ai/app/reports/1042

Next
  › hackerme scan get 1042 --findings   list every finding
```

Every command prints a readable screen in a terminal and a stable JSON envelope when piped (`--json` forces it). Run `hackerme <command> --help` for options and examples. The main command groups are `scan`, `domain`, `protection` (free weekly monitoring with `protection free`), `apikey`, `whoami` and `status`.

You can also [scan your website for free](https://hackerme.ai/) in the browser. No plugin to install.

## Who it is for

**Site owners.** Start scans and check findings without opening a dashboard. The CLI is a terminal view of [daily website security monitoring with HackerMe Autopilot](https://hackerme.ai/autopilot).

**Developers.** Keep the check next to the work. Pipe the JSON output into the tools you already use. The CLI never opens your repo, so you can run it from any directory.

**Agencies.** Many client domains, one table.

**CI and AI agents.** JSON output, exit codes grouped by kind, and a `next` list of literal commands make it easy to script.

## Why this CLI

- **It never touches your source.** No filesystem access to project files, no repository analysis, no pull requests.
- **Nothing lands on your server.** No WordPress plugin, no agent, no admin credentials.
- **Outside checks on a live site.** The same model as the HackerMe scanner you can already run in the browser.
- **Start free today.** The CLI is on npm now, and you can also [run a quick scan in the browser](https://hackerme.ai/) — a quick scan is free up to 3 times a month.

## Star this repo

If a terminal view of your site's security findings would be useful, star this repository so other site owners can find it. Issues and recipes are welcome here: cron, Slack, and CI snippets belong in this repo.

<p align="center">
  <a href="https://hackerme.ai/"><img src="assets/scanner-hero.png" alt="HackerMe free website security scanner — start a scan at hackerme.ai" width="800" /></a>
</p>

## FAQ

**Does this read my code?**
No. It only asks HackerMe about the domain you named. It does not read your project files or git history.

**Can I use it now?**
Yes. The package is on npm: `npm install -g hackerme` (or `npx hackerme`). Official launch is Tuesday, 1 December 2026. You can also run a [free website security scan](https://hackerme.ai/) today. A quick scan is free up to 3 times a month.

**Do I need an API key?**
No. You can sign in with `hackerme login --email`, or use an API key if you already have one. You can also use the scanner in the browser.

**Do I need to install a plugin?**
No. Checks run from the outside against the live site.

**Will the package run a postinstall script?**
No. The published package does not include one.

## License

[Apache License 2.0](LICENSE). Copyright 2026 Agura.

## Security and contributing

- [SECURITY.md](SECURITY.md) — report vulnerabilities by email, not in a public issue. See also [how HackerMe secures its platform](https://hackerme.ai/security).
- [CONTRIBUTING.md](CONTRIBUTING.md)
- [NOTICE](NOTICE)

## Links

- [HackerMe](https://hackerme.ai/) — free website security scanner
- [On-demand website vulnerability scan](https://hackerme.ai/manualscan)
- [Daily website security monitoring (Autopilot)](https://hackerme.ai/autopilot)
- [Website security guides](https://security.hackerme.ai/)
- [npm package](https://www.npmjs.com/package/hackerme)
