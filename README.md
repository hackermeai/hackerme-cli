<p align="center">
  <img src="assets/logo-wordmark-640x189.png" alt="HackerMe" width="320" />
</p>

<h1 align="center">HackerMe CLI</h1>

<p align="center"><strong>Website security scans from your terminal, a CI job or an AI agent.</strong><br />
Outside-in checks on a live site. Nothing to install on your server. The CLI never reads your source code.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/hackerme"><img src="https://img.shields.io/npm/v/hackerme.svg" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/hackerme"><img src="https://img.shields.io/node/v/hackerme.svg" alt="node version" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/hackermeai/hackerme-cli.svg" alt="license" /></a>
  <a href="https://github.com/hackermeai/hackerme-cli/stargazers"><img src="https://img.shields.io/github/stars/hackermeai/hackerme-cli.svg?style=social" alt="GitHub stars" /></a>
</p>

```bash
npx hackerme --help
```

`hackerme` is the command-line client for the [HackerMe free website security scanner](https://hackerme.ai/). Start a scan, wait for it, read the findings, and set up free monitoring for a domain, all without opening a dashboard.

Every command prints a readable screen to a human and a stable JSON envelope to a pipe. Errors carry a machine code, an exit code grouped by kind, and a `next` list of literal commands that move you forward, so a script or an AI agent can recover without parsing prose.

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

*(Example output.)*

## Install

```bash
npm install -g hackerme
```

Needs Node 20 or newer. To run it once without installing: `npx hackerme --help`.

## First scan in four commands

```bash
hackerme init                                       # pick an environment
hackerme login --email you@example.com              # hidden password prompt
hackerme scan create --target example.com --watch   # asks which tier, then waits
hackerme scan get <id> --findings                   # the id `scan create` printed
```

No account yet? `hackerme register` creates one (email verification is required before login). Already have an API key? `printf %s "$HACKERME_KEY" | hackerme init --api-key-stdin --env production --yes`.

Want something that costs nothing to try? Start free monitoring for a domain:

```bash
hackerme protection free --domain example.com
```

You can also run a free scan in the browser at [hackerme.ai](https://hackerme.ai/), no card needed.

## What it checks

HackerMe looks at your live site from the outside, the way a stranger on the internet would. Typical findings:

- Missing or weak security headers (Content-Security-Policy, HSTS and similar)
- Outdated TLS, or a server version header that should not be public
- Cookies missing flags such as `SameSite`
- Exposed files and paths, for example a browsable `.git` directory
- Injection and reflected-parameter issues on public pages
- Open login pages, and whether customer logins for the domain appear in stolen data

Six scan tiers, from a fast surface check to a full pentest: `quick`, `standard`, `deep`, `easm`, `agentic`, `pentest`. Run `hackerme scan types` to see what each one does and costs on your account.

## Use it in scripts and CI

```bash
# JSON on stdout when piped; prompts and progress go to stderr
hackerme scan get 1042 --findings | jq '.data'

# Exit codes are grouped by kind: 0 ok, 3 not logged in, 5 not enough tokens,
# 6 rate limited, 7 not found, 8 forbidden, 9 network
hackerme scan create --target example.com --type quick --watch --json
```

- `--json` forces the JSON envelope in a terminal; `--human` forces the readable screen.
- `HACKERME_HOME` moves the config directory (default `~/.hackerme`).
- The API key is read from stdin only (`--api-key-stdin`), never from a flag or environment variable.
- `NO_COLOR` and `--no-color` are respected.

## Agent skill

This repository includes an agent skill that lets AI agents (Claude Code, Codex, OpenClaw and other tools that support the Agent Skills format) run HackerMe website security scans for you.

```text
skills/hackerme-website-scan/
└── SKILL.md
```

To use it, copy the folder into your agent's skills directory, for example:

```bash
# Claude Code, personal skills
mkdir -p ~/.claude/skills
cp -r skills/hackerme-website-scan ~/.claude/skills/

# Claude Code, one project only
mkdir -p .claude/skills
cp -r skills/hackerme-website-scan .claude/skills/
```

Then ask in plain language: "scan my website example.com", "is my site secure?" or "check the security headers and SSL on example.com". The agent confirms the target with you, runs the HackerMe CLI, and gives you the report link.

Scanning requires a free HackerMe account (no credit card). The skill never asks you to paste a password or API key into the chat; you sign in from your own terminal.

## Commands

| Group | Commands |
|---|---|
| Setup | `init`, `register`, `login`, `logout` |
| Scanning | `scan create`, `scan list`, `scan get`, `scan watch`, `scan cancel`, `scan types` |
| Domains and monitoring | `domain add / verify / list / subdomains / remove`, `protection free / upgrade / list / show / findings / cancel`, `schedules` |
| Account | `whoami`, `status`, `tokens`, `apikey create / list / revoke`, `phone`, `stepup` |
| More | `open [page]`, `help [command]` |

Run `hackerme <command> --help` for options and worked examples, or read the [command reference](docs/REFERENCE.md).

## Why people use it

- **It never touches your source.** No project files, no repository analysis, no pull requests.
- **Nothing lands on your server.** No plugin, no agent, no admin password.
- **No postinstall script.** The published package does not run code on install.
- **Built for pipes.** Stable JSON envelope, grouped exit codes, copy-paste next steps.

## Star this repo

If a terminal view of your site's security findings is useful to you, a star helps other developers find it. Issues are welcome: cron, Slack and CI recipes belong here.

## FAQ

**Does it read my code?** No. It sends HackerMe the target you name and reads back findings.

**Do I need an API key?** No. Sign in with `hackerme login --email`, or pipe in a key if you already have one.

**Why are some findings hidden?** High and critical finding detail stays hidden until your phone is verified and your domain is verified with a DNS record (`hackerme domain add example.com`, then `hackerme domain verify <id>`).

**Does it run a postinstall script?** No.

## Links

- [HackerMe free website security scanner](https://hackerme.ai/)
- [Website security guides](https://security.hackerme.ai/)
- [Command reference](docs/REFERENCE.md)
- [npm package](https://www.npmjs.com/package/hackerme)
- [SECURITY.md](SECURITY.md): report vulnerabilities by email, not in a public issue

## About this repository

This repository holds the code published to npm as `hackerme` 0.1.0: the compiled JavaScript in `dist/`, the same files as the npm package. You can check that yourself:

```bash
npm pack hackerme@0.1.0 && tar xzf hackerme-0.1.0.tgz && diff -r package/dist dist
```

The CLI only talks to the HackerMe service (https://hackerme.ai by default), so it is useful with a HackerMe account. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to report bugs, request features and share recipes, and [CHANGELOG.md](CHANGELOG.md) for releases.

## Licence

[MIT](LICENSE). Copyright (c) 2026 AGURA BC LTD.
