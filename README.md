# HackerMe CLI

<p align="center">
  <img src="assets/logo-wordmark-640x189.png" alt="HackerMe" width="320" />
</p>

**See your website's security findings from the terminal you already use.**

HackerMe CLI is coming soon. It is a command-line client for the [HackerMe free website security scanner](https://hackerme.ai/). One command will start a check and show findings in your terminal. It never reads your source code. It does not install a plugin on your site.

**The scanner is already live.** A quick scan is free up to 3 times a month.

**[Run a free HackerMe security scan](https://hackerme.ai/)** · [Website security guides](https://security.hackerme.ai/)

## What it does

HackerMe checks your live website from the outside — the way a stranger on the internet would see it. The CLI will bring those results into your terminal. Need a deeper look at one domain today? Start an [on-demand website vulnerability scan](https://hackerme.ai/manualscan).

Typical findings include:

- Missing or weak security headers (Content-Security-Policy, HSTS, and similar)
- Outdated TLS, or a server version header that should not be public
- Cookies missing flags such as `SameSite`
- Exposed files and paths (for example a browsable `.git` directory)
- Injection and reflected-parameter issues on public pages
- Login pages left open, and whether customer logins for the domain appear in stolen data

The CLI does not install a plugin on your site, and it does not ask for an admin login, FTP password, or a copy of your repository.

## Commands (coming soon)

The CLI is not on npm yet. When it is published, the flow is designed to look like this:

```bash
npx hackerme init
hackerme show
hackerme show example.com
```

`npx hackerme init` will ask for a domain and an email, then start a check. `hackerme show` will list the sites you follow and their findings.

Until then, [scan your website for free](https://hackerme.ai/) in the browser. No plugin to install.

## Planned terminal output

```text
$ hackerme show

  DOMAIN               SCORE   C   H   M   L   CHECKED
  example.com             71    0   2   1   1   2d ago    ▲ changed
  client.example.net      94    0   0   1   2   2d ago
  new.example.org          —    ·   ·   ·   ·   —         first check running

  3 watched
```

```text
$ hackerme show example.com

  example.com
  Score 71/100 · checked 2d ago · ▲ changed since last check

  FINDINGS (4)
  1  ● HIGH     Missing Content-Security-Policy
  2  ● HIGH     Reflected parameter in a search endpoint
  3  ◐ MED      TLS 1.0 still negotiated
  4  ○ LOW      Server version header exposed
```

Planned flags include `--json` for scripts, `--fail-on high` for CI, and `--help`.

## Who it is for

**Site owners.** One command will show every domain you care about, and highlight when something has changed. No extra dashboard to remember. The CLI is a terminal view of [daily website security monitoring with HackerMe Autopilot](https://hackerme.ai/autopilot).

**Developers.** Keep the check next to the work. Pipe `--json` into the tools you already use. The CLI never opens your repo, so you will be able to run it from any directory.

**Agencies.** Many client domains, one table.

**CI.** An optional gate, when you want one, rather than a tool that fails the build the day you add it.

## Why this CLI

- **It never touches your source.** No filesystem access to project files, no repository analysis, no pull requests.
- **Nothing lands on your server.** No WordPress plugin, no agent, no admin credentials.
- **Outside checks on a live site.** The same model as the HackerMe scanner you can already run in the browser.
- **Start free today.** You do not have to wait for the CLI. [Run a quick scan in the browser](https://hackerme.ai/) — a quick scan is free up to 3 times a month.

## Star this repo

If a terminal view of your site's security findings would be useful, star this repository so other site owners can find it. Once the CLI is out, issues and recipes are welcome here: cron, Slack, and CI snippets belong in this repo.

<p align="center">
  <a href="https://hackerme.ai/"><img src="assets/scanner-hero.png" alt="HackerMe free website security scanner — start a scan at hackerme.ai" width="800" /></a>
</p>

## FAQ

**Does this read my code?**
No. It only asks HackerMe about the domain you named. It does not read your project files or git history.

**Can I use it now?**
The CLI is coming soon and is not on npm yet. You can run a [free website security scan](https://hackerme.ai/) today. A quick scan is free up to 3 times a month.

**Do I need an API key?**
No. When the CLI ships, `hackerme init` is designed to start with an email and a domain. Until then, use the scanner in the browser.

**Do I need to install a plugin?**
No. Checks run from the outside against the live site.

**Will the package run a postinstall script?**
No. The published package will not include one.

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
