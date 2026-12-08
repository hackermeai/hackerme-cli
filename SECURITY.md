# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security report.

Email [hackerme@agurainc.com](mailto:hackerme@agurainc.com) with:

- a description of the issue
- steps to reproduce, or the file or path involved
- the impact, if you know it
- the `hackerme --version` output

This address also takes reports about the HackerMe service at https://hackerme.ai/.

## What counts as a bug in this CLI

Treat any of these as a security bug and report it privately:

- the CLI reads files from your working directory or git repository and sends them anywhere
- a token, password or API key appears in logs, verbose output or `hackerme status`
- the package runs a postinstall script or ships a credential
- the CLI sends credentials to a host other than the API you configured

## Where the CLI keeps secrets

Session tokens, stored API keys and step-up grants live in `~/.hackerme/credentials.json` (mode 0600). `~/.hackerme/config.json` holds non-secret settings only. `HACKERME_HOME` moves both. See [docs/REFERENCE.md](docs/REFERENCE.md#credentials).
