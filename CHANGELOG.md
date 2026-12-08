# Changelog

All notable changes to `hackerme` are listed here. The format follows Keep a Changelog; versions follow semver.

## [0.1.0] - 2026-11-29

First public release on npm.

### Added
- Setup: `init`, `register`, `login` (with two-factor), `logout`.
- Scanning: `scan create`, `scan list`, `scan get` (with `--findings` and `--output`), `scan watch`, `scan cancel`, `scan types`. Six scan tiers: quick, standard, deep, easm, agentic, pentest.
- Domains: `domain add`, `domain verify`, `domain list`, `domain subdomains`, `domain remove`, `domain web`.
- Monitoring: `protection free`, `protection list`, `protection show`, `protection findings`, `protection cancel`, `protection upgrade`, `protection targets`, `schedules`.
- Account: `whoami`, `status`, `tokens`, `apikey` (create, list, revoke, use, forget), `phone`, `stepup`, `auth resend-verification`, `open`.
- Output contract: readable screens in a terminal, a stable JSON envelope when piped or with `--json`, exit codes grouped by kind, and a `next` list of literal commands in every error.
- API key input from stdin only (`--api-key-stdin`); there is no `--password` flag.
- Profiles with separate configuration and credentials (`--profile`), and `HACKERME_HOME` to relocate the config directory.
- No postinstall script. Requires Node 20 or newer.
