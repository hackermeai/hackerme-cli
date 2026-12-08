# Contributing

Thanks for wanting to help. What is most useful right now:

- **Bug reports** with the output of `hackerme --version`, `node --version`, your operating system and the exact command. `hackerme status` is safe to paste; never paste an API key, a token or a credentials file. Add `--json` output if it helps, with domains you do not want public replaced by example.com.
- **Feature requests** that say what you are trying to do in a script, a CI job or an agent. Requests we already know about: a `--fail-on <severity>` flag, an environment variable for the API key, SARIF output.
- **Recipes**: cron, GitHub Actions, GitLab CI and Slack snippets that call `hackerme`. Add them under `docs/recipes/` in a pull request.
- **Documentation fixes** in `README.md` and `docs/REFERENCE.md`.

## About code changes

This repository mirrors the code published to npm as `hackerme`. The `dist/` folder is the released build. Please open an issue before sending a pull request that changes `dist/`, so we can agree on the change first; accepted changes are made in Agura's development tree and shipped in the next npm release, and we will credit you in the changelog.

## Ground rules

- Never include credentials, real customer domains or scan reports in an issue or pull request.
- Use this tool only on sites you are responsible for.
- Security reports go to hackerme@agurainc.com, not to public issues. See [SECURITY.md](SECURITY.md).
