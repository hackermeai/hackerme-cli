# Contributing

Thank you for considering a contribution.

This repository is the public home of the HackerMe CLI. The client is coming soon, and this repo is the marketing and documentation home until the tool is published here.

The most useful contributions right now are issues: unclear copy, a missing recipe you will want, or a question the README should answer.

When the client source is published in this repository, please:

- Keep the tool external-only. Do not add code that reads the user's project files, git remotes, or environment, other than the documented config and flags.
- Do not add a `postinstall` script.
- Do not put tokens, passwords, or host-specific credentials in the repo, in fixtures, or in logs.
- Prefer small pull requests with tests for any change to interpretation or rendering.
- Run the test suite before opening a pull request (the exact command will be documented once the project is published).

## Reporting issues

Open an issue for docs or product feedback. For vulnerabilities, use [SECURITY.md](SECURITY.md) instead of a public issue.

## Code of conduct

Be precise and civil. Security findings and product disagreements are welcome; personal attacks are not.
