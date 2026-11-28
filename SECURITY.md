# Security policy

## This project

HackerMe CLI is a command-line client for [HackerMe](https://hackerme.ai/). It is designed to stay external-only: it should never read your source code, never open pull requests, and never write anything except a local config file under your home directory (by design, `~/.hackerme/config.json`).

The tool itself is not published yet, and this repository does not contain the client source. Please still report any sensitive material you find in the repo or in a later published package.

## Reporting a vulnerability

Please do not open a public issue for a security report.

Email [hackerme@agurainc.com](mailto:hackerme@agurainc.com) with:

- a description of the issue
- steps to reproduce, or the file or path involved
- the impact, if you know it

Reports will be acknowledged and followed up. If a published package is involved, please include the version number.

## What this tool should never do

If a released version of the CLI does any of the following, treat it as a bug and report it:

- reads files from your working directory or git repository
- sends your source, git remotes, or environment variables to HackerMe
- runs a `postinstall` script
- writes tokens or passwords to logs or verbose output
- ships a credential in the package

## Local config

If you already use HackerMe and a local CLI config may have leaked, sign in at [hackerme.ai](https://hackerme.ai/), review your account sessions, and remove the local config file (`rm ~/.hackerme/config.json`) if one exists.
