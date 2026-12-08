# HackerMe CLI reference

Command reference for `hackerme` 0.1.0. Adapted from the README published with the npm package; sections about the private development workflow were removed.

`hackerme` runs security scans against your own sites, reads the findings, and
keeps them monitored — from a terminal, a CI job, or an AI agent.

Every command prints a designed, readable screen to a human and a stable JSON
envelope to a pipe. Failures carry a machine code, a process exit code grouped by
kind, and a `next` array of literal commands that move you forward — so a script
or an agent can recover without parsing prose.

```
◆ Scan 1042  ● complete
  example.com · standard · 6m 00s

  Score      72 / 100
  Findings   4  2 high · 1 medium · 1 low
  Started    Sep 15, 2026 19:12  1d ago
  Report     https://hackerme.ai/app/reports/1042

Next
  › hackerme scan get 1042 --findings   list every finding
```

## Install

```bash
npm install -g hackerme
```

Requires Node 20 or newer. To run it once without installing: `npx hackerme --help`.

## First scan, in four commands

```bash
hackerme init                                   # pick an environment
hackerme login --email you@example.com          # hidden password prompt
hackerme scan create --target example.com --watch   # asks which tier, then waits
hackerme scan get <id> --findings               # the id `scan create` printed
```

If you already hold an API key, setup is a single command and no sign-in:

```bash
printf %s "$HACKERME_KEY" | hackerme init --api-key-stdin --env production --yes
hackerme whoami
```

The key is verified before it is stored, so a typo fails there rather than on
your next command.

> **Before your reports are useful, verify a domain.** High and critical finding
> *detail* is hidden until your phone is verified **and** you have verified
> the domain. A report that looks clean may just be redacted — see
> [Domains](#domains-verify-the-target).

## Commands

Run `hackerme <command> --help` for options and worked examples on any of these.
Every command has both.

### Setup

| Command | What it does |
|---|---|
| `init` | Create `~/.hackerme` and record the API endpoint for a profile |
| `register` | Create an account (email verification required before login) |
| `login` | Sign in; also completes two-factor with `--otp` |
| `logout` | Remove this profile's stored credentials (`--all` for every profile) |

### Scanning

| Command | What it does |
|---|---|
| `scan create` | Start a scan against a target you are authorized to test |
| `scan list` | List your scans, with filters |
| `scan get <id>` | Get a scan report (`--findings`, `--output`) |
| `scan watch <id>` | Wait for a scan to finish, with a live progress line |
| `scan cancel <id>` | Cancel a queued or running scan |
| `scan types` | Scan tiers and what each costs on this deployment |

### Targets and monitoring

| Command | What it does |
|---|---|
| `domain add <domain>` | Add a domain and get the DNS record that verifies it |
| `domain verify <id>` | Check whether the DNS record is visible yet |
| `domain list` | Your domains and their verification state |
| `domain subdomains <id>` | Subdomains discovered for a domain (`--refresh`) |
| `domain remove <id>` | Remove a domain |
| `domain web` | Link to the domains page |
| `protection free` | Start free monitoring for a domain |
| `protection upgrade` | Link to upgrade a domain to a paid plan |
| `protection list` | Every plan you have, paid and free |
| `protection show <domain\|plan-id>` | Plan detail: watched sites, status, last check |
| `protection findings <domain\|plan-id>` | What monitoring has found, per watched site — **paid plans only** |
| `protection targets add/remove` | Link to change watched sites (the price changes) |
| `protection cancel` | Stop a **free** plan (`--plan-id` takes a domain or an id) |
| `schedules` | Link to recurring scheduled scans |

### Account and security

| Command | What it does |
|---|---|
| `whoami` | The account behind the current credential |
| `status` | Local config and sign-in state (`--check` also pings the API) |
| `tokens` | Balance, locked tokens, and what they buy |
| `apikey create` | Create a key (`--use` to authenticate with it here) |
| `apikey list` / `revoke <id>` | List keys, or kill one immediately |
| `apikey use` / `forget` | Start or stop using a stored key on this profile |
| `phone set` | Set your number; asks for the code and finishes the job |
| `phone send-code` / `verify` | Re-send the code, or enter it non-interactively |
| `stepup request` / `verify` | Obtain an SMS grant — only needed non-interactively |
| `auth resend-verification` | Re-send the account verification email |

### More

| Command | What it does |
|---|---|
| `open [page]` | Print a link into the web app (`--launch` opens a browser) |
| `help [command]` | Help for a command |

## Global options

Available on every command, before or after the subcommand name.

| Flag | Environment | Description |
|---|---|---|
| `--json` | | JSON on stdout. **On by default when stdout is not a terminal** |
| `--human` | | Force human output even when piped |
| `--profile <name>` | `HACKERME_PROFILE` | Which stored profile to use (default `default`) |
| `--api-url <url>` | | Override the API base URL for one invocation |
| `--web-url <url>` | | Override the web app URL used for browser links |
| `--timezone <tz>` | | IANA zone sent as `X-Timezone`; affects schedule times |
| `--timeout <ms>` | | Request timeout (default 30000) |
| `--no-color` | `NO_COLOR` | Disable colour |
| `-v, --verbose` | | Log requests to stderr, secrets redacted |
| `-q, --quiet` | | Suppress informational output |

`-V, --version` prints the CLI version. `HACKERME_HOME` relocates the config
directory (default `~/.hackerme`). `FORCE_COLOR` turns colour on without a TTY.

Human output degrades on purpose: colour drops to 256 then 16 colours, box-drawing
falls back to ASCII where the terminal cannot render it, and under `NO_COLOR`,
`--no-color`, or a non-TTY stdout it is plain text. `--json` output is identical
in every case.

## Scanning

```bash
hackerme scan types                                   # tiers and live prices
hackerme scan create --target example.com --watch
hackerme scan list --status complete --limit 10
hackerme scan get 1042 --findings
hackerme scan get 1042 --output report.json           # full report, mode 0600
```

Six tiers, in ascending order of depth and cost:

| Tier | What it does |
|---|---|
| `quick` | Fast surface check — headers, TLS, obvious exposures |
| `standard` | The default — broad vulnerability sweep |
| `deep` | Thorough crawl and deeper probing |
| `easm` | External attack surface — subdomains and exposed assets |
| `agentic` | AI-driven exploration, follows leads a fixed scan cannot |
| `pentest` | The full multi-agent pentest, with exploit proof |

**Prices are not listed here on purpose.** Token costs are configuration read live from the API, so the only correct answer is the one `hackerme scan types` gives you.

Omit `--type` at a terminal and you get an arrow-key picker with those live
prices beside each tier.

`scan watch` draws a live progress line and
exits 0 when the scan reaches a terminal state. **Ctrl+C exits 130** and leaves
the scan running — the tokens are already spent, so interrupting the watch is
free but cancelling the scan is not. A `WATCH_TIMEOUT` likewise means *still
running*, not failed.

`--output` writes the complete report — metadata plus findings — as JSON with
mode `0600`, because a findings file is an inventory of how to attack your own
infrastructure.

### `--authorized-by` is optional, and never inferred

When given, the scan is stamped with that name, your IP and the time — an
on-record attestation naming who approved the scan. Useful for
client work and audit trails; the web app records nothing equivalent.

It is never defaulted. An AI agent driving this CLI is instructed never to supply
a name you have not given it, and to confirm the target with you before scanning
anything new.

## Domains: verify the target

```bash
hackerme domain add example.com      # prints the exact DNS TXT record to create
hackerme domain verify 12            # check whether it is visible yet
hackerme domain list
```

A failed check exits **8**, not 0 — DNS takes minutes to hours to propagate, so
re-run it later rather than looping tightly. Verifying at the **zone apex covers
every subdomain** under it, so there is no need to verify hosts one by one.

Until a domain is verified, `domain list` says so rather than letting you
discover it in a thin report:

```
◆ Domains  1 of 2 verified

  ID   DOMAIN                OWNERSHIP      ADDED
  ───────────────────────────────────────────────────
  12   example.com           ● verified     — unknown
  13   staging.example.net   ● unverified   — unknown

  ▲ 1 domain is unverified: high and critical finding detail stays hidden there.
```

A finding rendered as detail-hidden carries `redacted: true` in JSON. That is not
a clean result.

## Protection (Autopilot)

Free monitoring costs nothing, so it happens directly over the API. It runs only
a fraction of the checks a paid plan does, so its counts are real but partial —
`protection show` says as much above the numbers:

```bash
hackerme protection free --domain example.com     # free monitoring with change detection
hackerme protection list
hackerme protection show example.com
hackerme protection findings example.com
hackerme protection cancel --plan-id example.com --yes
```

**`show`, `findings` and `cancel --plan-id` take a domain as well as a plan id**,
because the domain is what you actually know. A full URL is accepted and
normalised (`https://example.com/` resolves the same as `example.com`). Both the
free and paid lists are searched.

Two edge cases, both deliberate:

- A domain with **two plans** (a free one kept alongside a paid one) refuses to
  guess — `AMBIGUOUS_DOMAIN`, exit **2**, naming both ids.
- An **unknown domain** exits **7** with `PLAN_NOT_FOUND`. A domain that is not
  yours gives exactly the same answer, so this cannot be used to probe what
  another account watches.

`changes` takes a watched-site id, not a domain — it is the command to reach for
when someone asks *"what changed on my site?"*. A `baseline` status means there is
nothing to compare against yet, which is a different claim from "no changes".

Paid plans are subscriptions, so upgrading and changing watched sites are browser
actions:

```bash
hackerme protection upgrade --domain example.com        # link, nothing charged
hackerme protection targets add --plan-id 10
hackerme protection targets remove --plan-id 10 --target-id 101
```

Adding or removing a watched site changes the plan's recurring price, so it is a
billing change confirmed on a page that shows you the new price.

## Payments happen in your browser, never here

This CLI has no command that charges a card, by design. Anything costing money
hands you a link and stops:

```bash
hackerme open buy-tokens
hackerme open plans
hackerme protection upgrade --domain example.com
hackerme schedules
```

```
◆ Buy scan tokens

  Continue in your browser
  https://hackerme.ai/app/buy-tokens

Next
  › hackerme open buy-tokens --launch   open the link for you
```

You complete the purchase on a page you can see, with your card handled by
Stripe's hosted checkout. Card details never reach the terminal, the CLI, or an
AI agent's context — which also keeps the whole product in PCI **SAQ A** rather
than SAQ D. An agent can get you to the right page; only you can buy.

`hackerme open` with no page lists every destination.

## Credentials

### Use an API key, not a password session

**An API key is the better credential for anything ongoing**, and not only
because it saves you signing in:

| | Password session | API key |
|---|---|---|
| Lifetime | 7 days, fixed | Yours to choose, or unlimited |
| **Revocable** | **No** — valid until it expires | **Yes**, instantly, from any session |
| Scope | Everything you can do | Reading and scanning; **cannot** change your password, phone, 2FA, or mint another key |

That second row is the important one. If a laptop is lost or a token leaks, a
session cannot be killed — the only remedy is changing your password. A key is
revoked in one command and stops working immediately.

```bash
hackerme apikey create --name ci --expires 2027-01-31 --use
hackerme apikey list
hackerme apikey revoke 12 --yes
```

`--use` stores the key for this profile **in place of** the password session — a
profile holds one identity, so the two never coexist. Prefer `--expires`: a key
with no expiry outlives the session token it replaced, and nothing tells you when
it has been copied. The key is shown **once** and cannot be retrieved again;
`--output <file>` writes it straight to a file at mode 0600 instead of to stdout.

Because a key deliberately cannot touch account security, `hackerme login` is
still how you change a password or phone number, and how you create more keys.
Managing keys while authenticated *by* a key fails with exit 3 — a key that can
mint keys is self-renewing. `hackerme apikey forget` drops the stored key and
returns you to signing in.

**Creating a key needs a verified phone**, because it is a sensitive action
requiring an SMS. Set the phone first, or you will walk into
`SENSITIVE_SCOPE_REQUIRED` → `stepup request` → `PHONE_REQUIRED`:

```bash
hackerme phone set --phone +972501234567    # sends the code and asks for it
hackerme apikey create --name laptop --expires 2027-01-31 --use
```

### There is no `--password` flag, and there will not be one

Command arguments are visible to every process on the machine via `ps`, are
written to shell history, and are recorded verbatim in AI-agent transcripts. A
password — or an API key — reaches the CLI in one of exactly two ways:

```bash
hackerme login --email you@example.com                     # hidden TTY prompt
printf %s "$PASSWORD" | hackerme login --email you@example.com --password-stdin
```

The same rule governs `hackerme apikey use` and `hackerme init --api-key-stdin`,
which read from stdin only.

### Two-factor login

At a terminal, a 2FA login is one command — you are prompted for the code, and a
mistyped code re-prompts up to three times. Non-interactively there is nobody to
prompt, so it becomes two commands; the first exits `3` and names the second:

```bash
$ hackerme login --email you@example.com --password-stdin --json
{ "ok": false, "error": { "code": "TWOFA_REQUIRED",
    "next": ["hackerme login --otp <6-digit-code>"] } }

$ hackerme login --otp 123456 --json
```

The challenge is held in the credential store between the two, so nothing has to
be passed by hand. `hackerme login --resend-otp` sends a new code.

### Step-up: when an action needs a fresh SMS

Some actions need SMS confirmation even though you are signed in. **At a terminal
this is handled for you** — the command sends the code, asks for it, and carries
on. It applies to `scan get`, `scan watch`, `apikey create`, and `phone set` when
replacing an already-verified number.

**`stepup request` / `stepup verify` exist for the non-interactive case only.**
They are what the JSON error names as `next`, because a script cannot be prompted:

```bash
$ hackerme apikey create --name ci --json
{ "ok": false, "error": { "code": "SENSITIVE_SCOPE_REQUIRED",
    "next": ["hackerme stepup request --scope generate_api_key"] } }

$ hackerme stepup request --scope generate_api_key
$ hackerme stepup verify  --scope generate_api_key --code 123456
$ hackerme apikey create --name ci --output ~/.hackerme/ci.key
```

The grant is stored and attached automatically. It lasts about 7 minutes and is
consumed by the action it authorized — one confirmation, one action. Your session
token is never elevated, so a stolen session cannot perform a sensitive action.

Scopes: `change_userinfo`, `view_report:<id>`, `generate_api_key`, `set_password`.

## Output contract

**Machine output goes to stdout. Everything else — prompts, warnings, progress,
spinners, verbose logs — goes to stderr.** `hackerme whoami --json | jq` is
always safe.

Success:

```json
{ "ok": true, "data": { "id": 1041, "status": "complete", "security_score": 88 } }
```

Failure:

```json
{
  "ok": false,
  "error": {
    "code": "PLAN_NOT_FOUND",
    "message": "No protection plan for nope.com on this account.",
    "next": ["hackerme protection list", "hackerme protection free --domain nope.com"],
    "details": { "domain": "nope.com", "watched_domains": ["example.com"] }
  }
}
```

`next` lists literal commands. It only ever names commands that exist in the
installed version — hints are filtered against the real command registry at
startup, so an agent can run one without first checking whether it exists.

### Exit codes

| Code | Meaning |
|---|---|
| 0 | Success |
| 1 | Unexpected error, or an unmapped server 5xx |
| 2 | Usage — bad flags, invalid input, ambiguous reference, malformed local state |
| 3 | Authentication required — not signed in, session expired, 2FA outstanding |
| 4 | Step-up required — the action needs a fresh SMS confirmation |
| 5 | Payment required — not enough tokens, or a plan is needed |
| 6 | Rate limited — see `details.retry_after_seconds` |
| 7 | Not found |
| 8 | Forbidden — unverified email/phone/domain, or a blocked scan |
| 9 | Network — could not reach the API |
| 130 | Interrupted with Ctrl+C during `scan watch` |

## Driving this from an AI agent

The CLI is built to be driven by an agent, and the contract above is the whole
interface:

- `--json` turns itself on when stdout is not a terminal, so structured output is
  never missed by accident.
- Every failure carries a stable `code`, an exit code grouping it by kind, and a
  `next` array of commands that exist.
- Exit codes let an agent branch before parsing anything: `3` means authenticate,
  `4` means get an SMS grant, `5` means hand the user a purchase link.
- Secrets never appear in arguments, so they stay out of the transcript.
- Nothing in this CLI can spend money, so an agent cannot be talked into it.

A reasonable permission allowlist for read-only commands:

```jsonc
// .claude/settings.json
{ "permissions": { "allow": [
    "Bash(hackerme whoami:*)",
    "Bash(hackerme status:*)",
    "Bash(hackerme scan list:*)",
    "Bash(hackerme scan get:*)"
] } }
```

### What the free watch reports

A free plan tells you **how many** issues are open and **what they are called**: `protection show <domain>` lists every finding by name and severity. Where a finding is, and how to fix it, is part of the paid product: `protection findings` refuses a free plan with exit 5 `UPGRADE_REQUIRED`.

## Files and platform support

Supported platforms: Linux, macOS and Windows (Node 20 or newer).

| Path | Mode | Contents |
|---|---|---|
| `~/.hackerme/` | `0700` | |
| `~/.hackerme/config.json` | `0600` | API URL, web URL, timezone, profiles — **no secrets** |
| `~/.hackerme/credentials.json` | `0600` | Session tokens, stored API keys, step-up grants |

`HACKERME_HOME` overrides the location on every platform. On Unix the CLI warns
on stderr if either file is readable beyond its owner, and restores `0600`
whenever it writes; writes are atomic, so a crash cannot truncate your
credentials. Windows has no equivalent bits — the files sit under your user
profile and inherit its ACL. `hackerme status` is safe to paste into a support
ticket: it reports file *paths and modes*, never their contents.

**Windows note:** password prompts need a real console. **Git Bash and MinTTY do
not provide one** — Node cannot disable echo there, so the CLI refuses to prompt
rather than display your password. Use PowerShell or Windows Terminal, or pipe
the password in:

```powershell
$env:PASSWORD | hackerme login --email you@example.com --password-stdin
```

### A note on `logout`

`logout` deletes the local credential. The API issues a stateless 7-day JWT with
no server-side session record, so there is no endpoint that can revoke a token
already handed out. If you believe a token was exposed, change your password —
or use an API key, which *can* be revoked.

## Profiles

Each profile has its own configuration **and** its own credential, so a work
account never collides with a personal one:

```bash
hackerme --profile work init --env production
hackerme --profile work login --email you@example.com
hackerme --profile work scan list
```

A profile holds one identity: storing an API key clears the session, and signing
in clears the key.
